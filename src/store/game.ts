'use client'
import { create } from 'zustand'
import { Chess, DEFAULT_POSITION, type Color, type Move } from 'chess.js'
import { bots, type Bot } from '@/engine/bots'
import type { EngineMove } from '@/engine/search'
import { advanceClock, createClock, presets, timeLeft, type ClockState, type Preset } from '@/utils/clock'
import { gameAt, initialFen, opposite, resultOf, timeoutResult, type Result } from '@/utils/chess'
import { playSound } from '@/utils/sound'
import { usePreferences } from './preferences'
import { useAnnotations } from './annotations'

export type Mode = 'bot' | 'local' | 'analysis'
export interface Setup { mode: Mode; bot: Bot; preset: Preset; side: Color | 'random' }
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
  premove: EngineMove | null
  session: number
  begin: (setup: Setup, imported?: Chess, rematchSide?: Color) => void
  play: (move: EngineMove, source?: 'human' | 'bot') => boolean
  queue: (move: EngineMove | null) => void
  seek: (ply: number) => void
  flip: () => void
  end: (kind: 'Resignation' | 'Timeout') => void
}
export const defaultSetup: Setup = { mode: 'bot', bot: bots[1], preset: presets[4], side: 'w' }
const startingClock = createClock(defaultSetup.preset)
export const useGame = create<GameState>((set, get) => ({
  game: new Chess(), start: DEFAULT_POSITION, history: [], cursor: 0,
  orientation: 'w', human: 'w', setup: defaultSetup,
  clock: startingClock, clockHistory: [startingClock], result: null, premove: null, session: 0,
  begin: (setup, imported = new Chess(), rematchSide) => {
    const human = rematchSide ?? (setup.side === 'random' ? (Math.random() < .5 ? 'w' : 'b') : setup.side)
    const history = imported.history({ verbose: true })
    const clock = createClock(setup.mode === 'analysis' ? presets[6] : setup.preset)
    useAnnotations.getState().clear()
    set(state => ({
      setup, human, orientation: human, history, cursor: history.length, game: imported,
      start: initialFen(imported, history), result: resultOf(imported), clock, premove: null,
      clockHistory: Array.from({ length: history.length + 1 }, () => clock), session: state.session + 1,
    }))
  },
  play: (move, source = 'human') => {
    const state = get()
    const { setup, cursor, history, start, human } = state
    const branching = setup.mode === 'analysis' && cursor !== history.length
    if ((!branching && cursor !== history.length && source === 'human') || (state.result && !branching)) return false
    const game = gameAt(start, history, branching ? cursor : history.length)
    const turn = game.turn()
    if (setup.mode === 'bot' && (source === 'human') !== (turn === human)) return false
    const now = Date.now()
    if (state.clock.preset.base && timeLeft(state.clock, turn, turn, now) <= 0) {
      get().end('Timeout')
      return false
    }
    let played: Move
    try { played = game.move(move) } catch { return false }
    for (const [key, value] of Object.entries(state.game.getHeaders())) {
      if (key !== "Result") game.setHeader(key, value)
    }
    const result = resultOf(game)
    let clock = advanceClock(state.clock, turn, now)
    if (result) clock = { ...clock, since: null }
    const nextHistory = [...history.slice(0, branching ? cursor : history.length), played]
    const nextCursor = cursor === history.length || source === 'human' ? nextHistory.length : cursor
    set({
      game, history: nextHistory, cursor: nextCursor, clock, result,
      clockHistory: [...state.clockHistory.slice(0, nextHistory.length), { ...clock, since: null }],
      premove: null,
    })
    if (usePreferences.getState().sound) {
      playSound(result ? 'end' : game.isCheck() ? 'check' : played.isKingsideCastle() || played.isQueensideCastle() ? 'castle' : played.captured ? 'capture' : 'move')
    }
    if (source === 'bot' && state.premove && !result && nextCursor === nextHistory.length) get().play(state.premove)
    return true
  },
  queue: premove => set({ premove }),
  seek: ply => {
    const state = get()
    const cursor = Math.max(0, Math.min(ply, state.history.length))
    if (cursor !== state.cursor) {
      useAnnotations.getState().clear()
      set({ cursor, premove: null })
    }
  },
  flip: () => set(state => ({ orientation: opposite(state.orientation) })),
  end: kind => {
    const { clock, game, setup, human, result } = get()
    if (result || setup.mode === 'analysis') return
    const turn = game.turn()
    const left = timeLeft(clock, turn, turn, Date.now())
    if (kind === 'Timeout' && (!clock.preset.base || left > 0)) return
    const outcome = kind === 'Timeout' ? timeoutResult(game, turn) : { title: kind, winner: opposite(setup.mode === 'bot' ? human : turn) }
    set({
      result: outcome, premove: null,
      clock: { ...clock, since: null, remaining: { ...clock.remaining, [turn]: left } },
    })
    if (usePreferences.getState().sound) playSound('end')
  },
}))
