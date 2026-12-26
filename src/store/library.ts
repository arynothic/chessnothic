'use client'
import { useEffect } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import type { Color } from 'chess.js'
import { useGame } from './game'
import { gameAt, readGame } from '@/utils/chess'
import { identifyOpening } from '@/utils/openings'

export type GameResult = '1-0' | '0-1' | '1/2-1/2'
export type Outcome = 'win' | 'loss' | 'draw'
export interface LibraryGame {
  id: string
  /** ISO timestamp of when the game ended. */
  date: string
  mode: 'bot' | 'local'
  white: string
  black: string
  bot?: { name: string; rating: number }
  /** The person's color in a bot game. */
  human?: Color
  timeControl: string
  result: GameResult
  termination: string
  opening?: { eco: string; name: string }
  /** Full moves, as a scoresheet counts them. */
  moves: number
  accuracy?: { w: number | null; b: number | null }
  pgn: string
}
export type LibraryFilter = 'all' | 'win' | 'loss' | 'draw' | 'bot' | 'local'

export const libraryLimit = 200

/** localStorage that keeps values in memory when the browser blocks it or it is full. */
const unsaved = new Map<string, string>()
export const safeStorage: StateStorage = {
  getItem: key => {
    const pending = unsaved.get(key)
    if (pending !== undefined) return pending
    try { return window.localStorage.getItem(key) } catch { return null }
  },
  setItem: (key, value) => {
    try { window.localStorage.setItem(key, value); unsaved.delete(key) } catch { unsaved.set(key, value) }
  },
  removeItem: key => {
    unsaved.delete(key)
    try { window.localStorage.removeItem(key) } catch { /* Nothing was stored. */ }
  },
}

interface LibraryState {
  games: LibraryGame[]
  /** Adds a game, or updates the saved one with the same ID. */
  save: (game: LibraryGame) => void
  remove: (id: string) => void
  clear: () => void
}
export const useLibrary = create<LibraryState>()(persist(
  set => {
    // Read storage before each write so games saved in another tab are kept.
    const change = (update: (games: LibraryGame[]) => LibraryGame[]) => {
      void useLibrary.persist.rehydrate()
      set(state => ({ games: update(state.games) }))
    }
    return {
      games: [],
      save: game => change(games => [{ ...games.find(({ id }) => id === game.id), ...game }, ...games.filter(({ id }) => id !== game.id)]
        .sort((a, b) => b.date.localeCompare(a.date)).slice(0, libraryLimit)),
      remove: id => change(games => games.filter(game => game.id !== id)),
      clear: () => change(() => []),
    }
  },
  {
    name: 'chessnothic-library', version: 1, skipHydration: true,
    storage: createJSONStorage(() => safeStorage),
    partialize: ({ games }) => ({ games }),
    merge: (saved, current) => {
      const games = (saved as Partial<LibraryState> | undefined)?.games
      return { ...current, games: Array.isArray(games) ? games : current.games }
    },
  },
))

/** The result from the person's side, or null for a decisive pass-and-play game. */
export function outcomeOf(game: LibraryGame): Outcome | null {
  if (game.result === '1/2-1/2') return 'draw'
  if (game.mode !== 'bot' || !game.human) return null
  return (game.result === '1-0') === (game.human === 'w') ? 'win' : 'loss'
}

export function libraryStats(games: LibraryGame[]) {
  const outcomes = games.filter(game => game.mode === 'bot')
    .sort((a, b) => b.date.localeCompare(a.date)).map(outcomeOf)
  const count = (outcome: Outcome) => outcomes.filter(item => item === outcome).length
  const latest = outcomes[0] ?? null
  const broken = outcomes.findIndex(item => item !== latest)
  return {
    games: games.length, rated: outcomes.length,
    win: count('win'), draw: count('draw'), loss: count('loss'),
    streak: latest ? { outcome: latest, length: broken < 0 ? outcomes.length : broken } : null,
  }
}

export function filterGames(games: LibraryGame[], filter: LibraryFilter, query = '') {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return games.filter(game => {
    if (filter === 'bot' || filter === 'local' ? game.mode !== filter : filter !== 'all' && outcomeOf(game) !== filter) return false
    const text = [game.white, game.black, game.opening?.name, game.opening?.eco, game.termination, game.timeControl, game.result, game.date.slice(0, 10)].join(' ').toLowerCase()
    return words.every(word => text.includes(word))
  })
}

type FinishedGame = Pick<ReturnType<typeof useGame.getState>, 'start' | 'history' | 'setup' | 'human' | 'result' | 'game'>

/** Builds a library entry from a finished game. Returns null for analysis, unfinished and empty games. */
export function libraryEntry(
  { start, history, setup, human, result, game }: FinishedGame,
  { id, date = new Date(), accuracy }: { id: string; date?: Date; accuracy?: LibraryGame['accuracy'] },
): LibraryGame | null {
  if (!result || setup.mode === 'analysis' || !history.length) return null
  const bot = setup.mode === 'bot' ? { name: setup.bot.name, rating: setup.bot.rating } : undefined
  const name = (color: Color) => bot ? (color === human ? 'You' : bot.name) : color === 'w' ? 'White' : 'Black'
  const { base, bonus } = setup.preset
  const code: GameResult = result.winner === 'w' ? '1-0' : result.winner === 'b' ? '0-1' : '1/2-1/2'
  const opening = identifyOpening(start, history.map(move => move.san))
  const replay = gameAt(start, history, history.length)
  const headers: Record<string, string> = {
    ...game.getHeaders(),
    Event: 'Chessnothic', White: name('w'), Black: name('b'), Result: code,
    Date: `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`,
    TimeControl: base ? `${base}+${bonus}` : '-', Termination: result.title,
    ...(opening && { ECO: opening.eco, Opening: opening.name }),
  }
  for (const [key, value] of Object.entries(headers)) replay.setHeader(key, value)
  return {
    id, date: date.toISOString(), mode: setup.mode, white: name('w'), black: name('b'),
    ...(bot && { bot, human }),
    timeControl: base ? `${base / 60}+${bonus}` : 'Untimed',
    result: code, termination: result.title,
    ...(opening && { opening: { eco: opening.eco, name: opening.name } }),
    moves: Math.ceil(history.length / 2),
    ...(accuracy && { accuracy }),
    pgn: replay.pgn({ maxWidth: 80 }),
  }
}

let recorded: { session: number; id: string; date: Date; saved: boolean } | null = null
/** Saves each finished game once. Mount it in one place; accuracy can arrive later. */
export function useLibraryRecorder(accuracy?: LibraryGame['accuracy'] | null) {
  const { start, history, setup, human, result, game, session } = useGame()
  const white = accuracy?.w
  const black = accuracy?.b
  useEffect(() => {
    if (!result) return
    if (recorded?.session !== session) {
      recorded = { session, saved: false, date: new Date(), id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` }
    }
    const entry = libraryEntry({ start, history, setup, human, result, game }, {
      id: recorded.id, date: recorded.date,
      accuracy: white === undefined || black === undefined ? undefined : { w: white, b: black },
    })
    if (!entry) return
    // A game deleted after it was saved stays deleted.
    if (recorded.saved && !useLibrary.getState().games.some(({ id }) => id === entry.id)) return
    useLibrary.getState().save(entry)
    recorded.saved = true
  }, [start, history, setup, human, result, game, session, white, black])
}

/** Loads a saved game into the main board in analysis mode. */
export function openLibraryGame(entry: LibraryGame) {
  const { begin, setup } = useGame.getState()
  begin({ ...setup, mode: 'analysis', side: entry.human ?? 'w' }, readGame(entry.pgn, 'PGN'))
}
