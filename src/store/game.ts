'use client'
import { create } from 'zustand'
import { Chess, DEFAULT_POSITION, type Color, type Move } from 'chess.js'
import { bots, type Bot } from '@/engine/bots'
import { search, type EngineMove } from '@/engine/search'
import { advanceClock, createClock, presets, restoreClock, timeLeft, type ClockState, type Preset } from '@/utils/clock'
import { claimableDraw, gameAt, initialFen, liveResult, opposite, pieceAfter, timeoutResult, type Result } from '@/utils/chess'
import { playSound, type Sound, type SoundOptions } from '@/utils/sound'
import { usePreferences } from './preferences'
import { useAnnotations } from './annotations'

export type Mode = 'bot' | 'local' | 'analysis'
export interface Setup { mode: Mode; bot: Bot; preset: Preset; side: Color | 'random' }
/** A complete analysis line. Line 0 is the mainline. */
interface Line { id: number; moves: Move[]; outcome?: string }
/** A line that leaves the one on the board after `parent` plies. `moves` starts at the point where it departs. */
export interface Variation { id: number; parent: number; moves: Move[]; main: boolean }
export type Variations = Record<number, Variation[]>
export interface DrawOffer { by: Color; ply: number; status: 'pending' | 'declined' }
interface GameState {
  game: Chess
  start: string
  history: Move[]
  cursor: number
  orientation: Color
  human: Color
  setup: Setup
  clock: ClockState
  clockHistory: ClockState[]
  result: Result | null
  /** The next queued move. Always the first entry of `premoves`. */
  premove: EngineMove | null
  premoves: EngineMove[]
  session: number
  drawOffer: DrawOffer | null
  /** The latest move made on the board, numbered so repeats can be told apart. Navigation leaves it alone. */
  played: { move: Move; count: number } | null
  lines: Line[]
  activeLine: number
  /** Lines that branch off the one on the board, keyed by the number of plies before the branch. */
  variations: Variations
  begin: (setup: Setup, imported?: Chess, rematchSide?: Color) => void
  play: (move: EngineMove, source?: 'human' | 'bot') => boolean
  /** Replaces the whole premove queue with one move, or clears it. */
  queue: (move: EngineMove | null) => void
  /** Adds a move to the end of the premove queue. */
  enqueuePremove: (move: EngineMove) => boolean
  clearPremoves: () => void
  seek: (ply: number) => void
  flip: () => void
  end: (kind: 'Resignation' | 'Timeout') => void
  takeback: () => boolean
  offerDraw: () => boolean
  acceptDraw: () => boolean
  declineDraw: () => boolean
  claimDraw: () => boolean
  loadVariation: (id: number) => boolean
  returnToMainline: () => boolean
}
type Snapshot = Pick<GameState, 'setup' | 'history' | 'cursor' | 'result' | 'game' | 'human' | 'start' | 'drawOffer'>

export const defaultSetup: Setup = { mode: 'bot', bot: bots[1], preset: presets[4], side: 'w' }
export const premoveLimit = 10
/** Plies to wait before repeating a declined draw offer. */
export const drawOfferGap = 6

const startingClock = createClock(defaultSetup.preset)
const queued = (premoves: EngineMove[]) => ({ premoves, premove: premoves[0] ?? null })
const cue = (sound: Sound, options?: SoundOptions) => { if (usePreferences.getState().sound) playSound(sound, options) }
const finale = (result: Result): Sound => result.winner ? 'end' : 'draw'

/** The ply a takeback returns to, or null when nothing can be taken back. */
export function takebackPly({ setup, history, cursor, result, human, start }: Snapshot) {
  if (!history.length) return null
  if (setup.mode === 'analysis') return cursor === history.length ? history.length - 1 : null
  if (result) return null
  if (setup.mode === 'local') return history.length - 1
  const first = start.split(' ')[1]
  for (let ply = history.length - 1; ply >= 0; ply--) {
    if ((ply % 2 === 0) === (first === human)) return ply
  }
  return null
}
export function canOfferDraw({ setup, history, result, drawOffer }: Snapshot) {
  return setup.mode !== 'analysis' && !result && history.length >= 2
    && (!drawOffer || (drawOffer.status === 'declined' && history.length - drawOffer.ply >= drawOfferGap))
}
/** The draw the player to move can claim right now. */
export function drawClaim({ setup, game, human, result }: Snapshot) {
  if (setup.mode === 'analysis' || result || (setup.mode === 'bot' && game.turn() !== human)) return null
  return claimableDraw(game)
}
/** Bots take a draw when they stand worse, or when a long or simplified game is level. */
function botAcceptsDraw({ start, history, human }: Snapshot) {
  const game = gameAt(start, history, history.length)
  const score = search(game, 2, 80).score * (human === 'w' ? -1 : 1)
  if (score <= -150) return true
  const pieces = game.board().flat().filter(piece => piece && piece.type !== 'p' && piece.type !== 'k').length
  return score <= 40 && (history.length >= 80 || pieces <= 4)
}

function sharedPlies(a: Move[], b: Move[]) {
  let ply = 0
  while (ply < a.length && ply < b.length && a[ply].lan === b[ply].lan) ply++
  return ply
}
const beginsWith = (line: Move[], opening: Move[]) => sharedPlies(line, opening) === opening.length
/** Removes side lines that another line already contains in full. */
const tidy = (lines: Line[], active: number) => lines.filter(line => line.id === 0 || line.id === active
  || !lines.some(other => other.id !== line.id && beginsWith(other.moves, line.moves)))
function branches(lines: Line[], active: number, history: Move[]) {
  const variations: Variations = {}
  for (const line of lines) {
    const parent = sharedPlies(line.moves, history)
    if (line.id === active || parent === line.moves.length) continue
    ;(variations[parent] ??= []).push({ id: line.id, parent, moves: line.moves.slice(parent), main: line.id === 0 })
  }
  return variations
}
function copyHeaders(from: Chess, to: Chess, outcome?: string) {
  for (const [key, value] of Object.entries(from.getHeaders())) if (key !== 'Result') to.setHeader(key, value)
  if (outcome) to.setHeader('Result', outcome)
}
/** Everything that changes when an analysis line is put on the board. */
function show(state: GameState, lines: Line[], active: number, cursor: number) {
  const kept = tidy(lines, active)
  const { moves, outcome } = kept.find(line => line.id === active) ?? kept[0]
  const game = gameAt(state.start, moves, moves.length)
  copyHeaders(state.game, game, outcome)
  return {
    game, history: moves, cursor, lines: kept, activeLine: active, variations: branches(kept, active, moves),
    result: liveResult(game, state.start, moves), drawOffer: null, ...queued([]),
    clockHistory: Array.from({ length: moves.length + 1 }, () => state.clock),
  }
}

export const useGame = create<GameState>((set, get) => {
  function conclude(result: Result) {
    const { clock, game } = get()
    const turn = game.turn()
    const left = timeLeft(clock, turn, turn, Date.now())
    set({
      result, drawOffer: null, ...queued([]),
      clock: { ...clock, since: null, remaining: { ...clock.remaining, [turn]: left } },
    })
    cue(finale(result))
  }
  /** Ends the game if the player to move has run out of time. */
  function flagged() {
    const { clock, game, setup, result } = get()
    const turn = game.turn()
    if (result || setup.mode === 'analysis' || !clock.preset.base || timeLeft(clock, turn, turn, Date.now()) > 0) return false
    get().end('Timeout')
    return true
  }
  function announce(move: Move, game: Chess, result: Result | null, delay = 0) {
    cue(result ? finale(result) : game.isCheck() ? 'check' : move.promotion ? 'promote'
      : move.isKingsideCastle() || move.isQueensideCastle() ? 'castle' : move.captured ? 'capture' : 'move', { delay })
  }
  const record = (move: Move) => ({ move, count: (get().played?.count ?? 0) + 1 })

  function explore(move: EngineMove) {
    const state = get()
    const { history, cursor, start, activeLine } = state
    if (state.result && cursor === history.length) return false
    const position = gameAt(start, history, cursor)
    const played = attempt(position, move, usePreferences.getState().autoQueen)
    if (!played) { cue('illegal'); return false }
    const result = liveResult(position, start, [...history.slice(0, cursor), played])
    if (history[cursor]?.lan === played.lan) set({ cursor: cursor + 1, played: record(played) })
    else {
      const moves = [...history.slice(0, cursor), played]
      const branching = cursor < history.length
      const known = branching || activeLine !== 0
        ? state.lines.find(line => line.id !== activeLine && beginsWith(line.moves, moves)) : undefined
      const id = known?.id ?? (branching ? Math.max(...state.lines.map(line => line.id)) + 1 : activeLine)
      const lines = known ? state.lines
        : branching ? [...state.lines, { id, moves }]
        : state.lines.map(line => line.id === id ? { id, moves } : line)
      set({ ...show(state, lines, id, cursor + 1), played: record(played) })
    }
    announce(played, position, result)
    return true
  }

  function advance(move: EngineMove, source: 'human' | 'bot', premoves: EngineMove[] | null): boolean {
    const state = get()
    const { setup, cursor, history, start, human } = state
    if (state.result || (cursor !== history.length && source === 'human')) return false
    const game = gameAt(start, history, history.length)
    const turn = game.turn()
    if (setup.mode === 'bot' && (source === 'human') !== (turn === human)) return false
    if (flagged()) return false
    const now = Date.now()
    const played = attempt(game, move, premoves !== null || usePreferences.getState().autoQueen)
    if (!played) {
      if (source === 'human' && !premoves) cue('illegal')
      return false
    }
    copyHeaders(state.game, game)
    const nextHistory = [...history, played]
    // The engine stops searching once a draw can be claimed, so a bot to move always claims it.
    const botToMove = setup.mode === 'bot' && game.turn() !== human
    const result = liveResult(game, start, nextHistory) ?? (botToMove ? claimableDraw(game) : null)
    let clock = advanceClock(state.clock, turn, now)
    if (result) clock = { ...clock, since: null }
    const nextCursor = cursor === history.length ? nextHistory.length : cursor
    const { drawOffer } = state
    const answered = drawOffer?.status === 'pending' && drawOffer.by !== turn
    const line = { id: 0, moves: nextHistory }
    set({
      game, history: nextHistory, cursor: nextCursor, clock, result, played: record(played), lines: [line],
      clockHistory: [...state.clockHistory.slice(0, nextHistory.length), { ...clock, since: null }],
      drawOffer: result || answered ? null : drawOffer,
      ...queued(result ? [] : source === 'bot' ? state.premoves : premoves ?? []),
    })
    announce(played, game, result, premoves ? .11 : 0)
    if (source === 'bot' && !result && state.premoves.length) {
      const [next, ...rest] = state.premoves
      const allowed = usePreferences.getState().premoveEnabled && nextCursor === nextHistory.length
      if (!allowed || !advance(next, 'human', rest)) set(queued([]))
    }
    return true
  }

  return {
    game: new Chess(), start: DEFAULT_POSITION, history: [], cursor: 0,
    orientation: 'w', human: 'w', setup: defaultSetup,
    clock: startingClock, clockHistory: [startingClock], result: null, session: 0, ...queued([]),
    drawOffer: null, played: null, lines: [{ id: 0, moves: [] }], activeLine: 0, variations: {},
    begin: (setup, imported = new Chess(), rematchSide) => {
      const previous = get()
      const human = rematchSide ?? (setup.side === 'random' ? (Math.random() < .5 ? 'w' : 'b') : setup.side)
      const history = imported.history({ verbose: true })
      const start = initialFen(imported, history)
      const clock = createClock(setup.mode === 'analysis' ? presets[6] : setup.preset)
      // Reopening the line already under analysis keeps its variations.
      const same = setup.mode === 'analysis' && previous.setup.mode === 'analysis' && previous.start === start && history.length > 0
        && previous.history.length === history.length && beginsWith(previous.history, history)
      const { Result: outcome } = imported.getHeaders()
      useAnnotations.getState().reset()
      set({
        setup, human, orientation: human, history, cursor: history.length, game: imported, start, clock,
        result: liveResult(imported, start, history), drawOffer: null, played: null, ...queued([]),
        clockHistory: Array.from({ length: history.length + 1 }, () => clock), session: previous.session + 1,
        ...(same ? {} : {
          lines: [{ id: 0, moves: history, outcome: outcome === '*' ? undefined : outcome }], activeLine: 0, variations: {},
        }),
      })
      if (setup.mode !== 'analysis') cue('start')
    },
    play: (move, source = 'human') => get().setup.mode === 'analysis' ? explore(move) : advance(move, source, null),
    queue: move => {
      if (!move) { get().clearPremoves(); return }
      if (!usePreferences.getState().premoveEnabled) return
      set(queued([move]))
      cue('premove')
    },
    enqueuePremove: move => {
      const { setup, game, human, result, premoves, cursor, history } = get()
      if (!usePreferences.getState().premoveEnabled || setup.mode !== 'bot' || result || game.turn() === human) return false
      if (cursor !== history.length || premoves.length >= premoveLimit || move.from === move.to) return false
      if (pieceAfter(game, premoves, move.from)?.color !== human) return false
      set(queued([...premoves, move]))
      cue('premove')
      return true
    },
    clearPremoves: () => { if (get().premoves.length || get().premove) set(queued([])) },
    seek: ply => {
      const state = get()
      const cursor = Math.max(0, Math.min(ply, state.history.length))
      if (cursor !== state.cursor) {
        useAnnotations.getState().reset()
        set({ cursor, ...queued([]) })
      }
    },
    flip: () => set(state => ({ orientation: opposite(state.orientation) })),
    end: kind => {
      const { clock, game, setup, human, result } = get()
      if (result || setup.mode === 'analysis') return
      const turn = game.turn()
      if (kind === 'Timeout' && (!clock.preset.base || timeLeft(clock, turn, turn, Date.now()) > 0)) return
      conclude(kind === 'Timeout' ? timeoutResult(game, turn) : { title: kind, winner: opposite(setup.mode === 'bot' ? human : turn) })
    },
    takeback: () => {
      if (flagged()) return false
      const state = get()
      const ply = takebackPly(state)
      if (ply === null) return false
      const history = state.history.slice(0, ply)
      useAnnotations.getState().reset()
      if (state.setup.mode === 'analysis') {
        const parent = state.activeLine === 0 ? undefined
          : state.lines.find(line => line.id !== state.activeLine && beginsWith(line.moves, history))
        // Undoing the move that opened a side line returns to the line it came from.
        const lines = parent ? state.lines.filter(line => line.id !== state.activeLine)
          : state.lines.map(line => line.id === state.activeLine ? { id: line.id, moves: history } : line)
        set(show(state, lines, parent?.id ?? state.activeLine, ply))
        return true
      }
      const game = gameAt(state.start, history, ply)
      copyHeaders(state.game, game)
      const clock = restoreClock(state.clock, state.clockHistory[ply], ply > 0 && state.clock.since !== null, Date.now())
      set({
        game, history, cursor: ply, clock, clockHistory: state.clockHistory.slice(0, ply + 1),
        drawOffer: null, ...queued([]), lines: [{ id: 0, moves: history }],
      })
      cue('move')
      return true
    },
    offerDraw: () => {
      if (flagged()) return false
      const state = get()
      if (!canOfferDraw(state)) return false
      const by = state.setup.mode === 'bot' ? state.human : state.game.turn()
      const ply = state.history.length
      if (state.setup.mode === 'bot' && botAcceptsDraw(state)) {
        conclude({ title: 'Draw by agreement' })
        return true
      }
      set({ drawOffer: { by, ply, status: state.setup.mode === 'bot' ? 'declined' : 'pending' } })
      cue('notify')
      return true
    },
    acceptDraw: () => {
      if (flagged()) return false
      const { drawOffer, result } = get()
      if (result || drawOffer?.status !== 'pending') return false
      conclude({ title: 'Draw by agreement' })
      return true
    },
    declineDraw: () => {
      const { drawOffer, result } = get()
      if (result || drawOffer?.status !== 'pending') return false
      set({ drawOffer: { ...drawOffer, status: 'declined' } })
      return true
    },
    claimDraw: () => {
      if (flagged()) return false
      const claim = drawClaim(get())
      if (!claim) return false
      conclude(claim)
      return true
    },
    loadVariation: id => {
      const state = get()
      const line = state.lines.find(candidate => candidate.id === id)
      if (state.setup.mode !== 'analysis' || !line || id === state.activeLine) return false
      useAnnotations.getState().reset()
      set(show(state, state.lines, id, Math.min(line.moves.length, sharedPlies(line.moves, state.history) + 1)))
      return true
    },
    returnToMainline: () => {
      const state = get()
      if (state.setup.mode !== 'analysis' || state.activeLine === 0) return false
      useAnnotations.getState().reset()
      set(show(state, state.lines, 0, Math.min(state.cursor, sharedPlies(state.lines[0].moves, state.history))))
      return true
    },
  }
})

/** Plays a move if it is legal. A pawn that reaches the last rank with no piece chosen can become a queen. */
function attempt(game: Chess, move: EngineMove, autoQueen: boolean): Move | null {
  const promotes = !move.promotion && autoQueen && game.get(move.from)?.type === 'p' && /[18]$/.test(move.to)
  try { return game.move(promotes ? { ...move, promotion: 'q' } : move) } catch { return null }
}
