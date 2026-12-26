'use client'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { puzzles, type Puzzle, type PuzzleTheme } from '@/components/puzzles/puzzles.data'
import { safeStorage } from './library'

export type ThemeFilter = PuzzleTheme | 'all'
export type RushMinutes = 3 | 5
export const rushStrikes = 3
export const startingRating = 1000

export interface Rush {
  minutes: RushMinutes
  endsAt: number
  score: number
  strikes: number
  /** Puzzles already served in this run. */
  seen: string[]
  status: 'running' | 'finished'
  reason?: 'time' | 'strikes' | 'cleared'
  record?: boolean
}
interface Saved {
  rating: number
  solved: string[]
  attempts: number
  streak: number
  bestStreak: number
  hintsUsed: number
  skipped: number
  rushBest: Record<RushMinutes, number>
  dailySolved: string | null
  theme: ThemeFilter
  currentId: string
}
interface PuzzleState extends Saved {
  /** Increases each time a puzzle is served, so the board can reset. */
  serving: number
  /** Whether the current puzzle already counted toward rating and streak. */
  settled: boolean
  hinted: boolean
  lastChange: number | null
  today: string | null
  rush: Rush | null
  hydrate: () => void
  open: (id: string) => void
  next: () => void
  skip: () => void
  setTheme: (theme: ThemeFilter) => void
  hint: () => void
  solve: () => void
  /** A wrong move, or asking for the solution. */
  fail: () => void
  startRush: (minutes: RushMinutes, now?: number) => void
  /** Ends the run if its time is up. */
  checkRush: (now?: number) => void
  nextRush: () => void
  exitRush: () => void
  reset: () => void
}

const byId = new Map(puzzles.map(puzzle => [puzzle.id, puzzle]))
export const getPuzzle = (id: string): Puzzle => byId.get(id) ?? puzzles[0]

/** Rating change against a puzzle. A hinted solve gains at most a quarter. */
export function ratingChange(rating: number, puzzleRating: number, won: boolean, hinted = false) {
  const expected = 1 / (1 + 10 ** ((puzzleRating - rating) / 400))
  const change = 32 * ((won ? 1 : 0) - expected)
  return Math.round(won && hinted ? change / 4 : change)
}

export const dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
/** The same puzzle for everyone on a given day. Every puzzle appears once per cycle. */
export function dailyPuzzle(day = dayKey()): Puzzle {
  const number = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
  // 41 shares no factor with the list length, which spreads ratings from day to day.
  return puzzles[(number * 41) % puzzles.length]
}

export const themePool = (theme: ThemeFilter) => theme === 'all' ? puzzles : puzzles.filter(puzzle => puzzle.themes.includes(theme))
/** Picks an unsolved puzzle near the rating, then falls back to solved ones. */
export function pickPuzzle(theme: ThemeFilter, rating: number, solved: readonly string[], current?: string, random = Math.random) {
  const pool = themePool(theme).filter(puzzle => puzzle.id !== current)
  const done = new Set(solved)
  const fresh = pool.filter(puzzle => !done.has(puzzle.id))
  if (!fresh.length) return pool[Math.floor(random() * pool.length)] ?? getPuzzle(current ?? '')
  const near = [...fresh].sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, 4)
  return near[Math.floor(random() * near.length)]
}
/** Rush gets harder with each puzzle, with a little variety at every step. */
function pickRush(seen: readonly string[]) {
  const left = puzzles.filter(puzzle => !seen.includes(puzzle.id))
  return left[Math.floor(Math.random() * Math.min(3, left.length))] as Puzzle | undefined
}

const defaults: Saved = {
  rating: startingRating, solved: [], attempts: 0, streak: 0, bestStreak: 0, hintsUsed: 0, skipped: 0,
  rushBest: { 3: 0, 5: 0 }, dailySolved: null, theme: 'all', currentId: puzzles[10].id,
}

export const usePuzzles = create<PuzzleState>()(persist(
  (set, get) => {
    const serve = (id: string) => set(state => ({ currentId: id, serving: state.serving + 1, settled: false, hinted: false, lastChange: null }))
    const finish = (rush: Rush, reason: Rush['reason']) => {
      const best = get().rushBest
      const record = rush.score > best[rush.minutes]
      set({
        rush: { ...rush, status: 'finished', reason, record },
        rushBest: record ? { ...best, [rush.minutes]: rush.score } : best,
      })
    }
    const running = () => {
      const { rush } = get()
      return rush?.status === 'running' ? rush : null
    }
    return {
      ...defaults, serving: 0, settled: false, hinted: false, lastChange: null, today: null, rush: null,
      hydrate: () => {
        if (!usePuzzles.persist.hasHydrated()) void usePuzzles.persist.rehydrate()
        set({ today: dayKey() })
      },
      open: id => serve(getPuzzle(id).id),
      next: () => {
        const { theme, rating, solved, currentId } = get()
        serve(pickPuzzle(theme, rating, solved, currentId).id)
      },
      skip: () => {
        if (!get().settled) set(state => ({ skipped: state.skipped + 1, streak: 0 }))
        get().next()
      },
      setTheme: theme => {
        set({ theme })
        if (theme !== 'all' && !getPuzzle(get().currentId).themes.includes(theme)) get().next()
      },
      hint: () => {
        if (get().rush || get().settled) return
        set(state => ({ hinted: true, hintsUsed: state.hintsUsed + 1 }))
      },
      solve: () => {
        const rush = running()
        const { settled, currentId, solved, rating, hinted, streak, bestStreak, attempts } = get()
        if (get().rush && !rush) return
        if (settled) return
        const isNew = !solved.includes(currentId)
        const nextSolved = isNew ? [...solved, currentId] : solved
        if (rush) {
          set({ settled: true, solved: nextSolved, rush: { ...rush, score: rush.score + 1 } })
          return
        }
        // Replays keep the streak going but cannot be used to gain rating.
        const change = isNew ? ratingChange(rating, getPuzzle(currentId).rating, true, hinted) : 0
        const today = dayKey()
        set({
          settled: true, solved: nextSolved, attempts: attempts + 1, rating: rating + change, lastChange: change,
          streak: streak + 1, bestStreak: Math.max(bestStreak, streak + 1), today,
          ...(dailyPuzzle(today).id === currentId && { dailySolved: today }),
        })
      },
      fail: () => {
        const rush = running()
        if (get().settled || (get().rush && !rush)) return
        if (rush) {
          const struck = { ...rush, strikes: rush.strikes + 1 }
          set({ settled: true, rush: struck })
          if (struck.strikes >= rushStrikes) finish(struck, 'strikes')
          return
        }
        const { rating, currentId, solved } = get()
        const change = solved.includes(currentId) ? 0 : Math.max(100 - rating, ratingChange(rating, getPuzzle(currentId).rating, false))
        set(state => ({ settled: true, attempts: state.attempts + 1, rating: rating + change, lastChange: change, streak: 0 }))
      },
      startRush: (minutes, now = Date.now()) => {
        const first = pickRush([]) ?? puzzles[0]
        set({ rush: { minutes, endsAt: now + minutes * 60_000, score: 0, strikes: 0, seen: [first.id], status: 'running' } })
        serve(first.id)
      },
      checkRush: (now = Date.now()) => {
        const rush = running()
        if (rush && now >= rush.endsAt) finish(rush, 'time')
      },
      nextRush: () => {
        const rush = running()
        if (!rush) return
        const puzzle = pickRush(rush.seen)
        if (!puzzle) { finish(rush, 'cleared'); return }
        set({ rush: { ...rush, seen: [...rush.seen, puzzle.id] } })
        serve(puzzle.id)
      },
      exitRush: () => {
        const rush = running()
        if (rush) finish(rush, 'time')
        set({ rush: null })
        get().next()
      },
      reset: () => {
        set({ ...defaults, rush: null })
        serve(defaults.currentId)
      },
    }
  },
  {
    name: 'chessnothic-puzzles', version: 1, skipHydration: true,
    storage: createJSONStorage(() => safeStorage),
    partialize: (state): Saved => ({
      rating: state.rating, solved: state.solved, attempts: state.attempts, streak: state.streak, bestStreak: state.bestStreak,
      hintsUsed: state.hintsUsed, skipped: state.skipped, rushBest: state.rushBest, dailySolved: state.dailySolved,
      theme: state.theme, currentId: state.currentId,
    }),
    merge: (saved, current) => {
      const state = { ...current, ...(saved as Partial<Saved> | undefined) }
      return { ...state, currentId: getPuzzle(state.currentId).id }
    },
  },
))
