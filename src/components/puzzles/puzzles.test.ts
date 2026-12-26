import { beforeEach, describe, expect, test } from 'bun:test'
import { Chess, type Square } from 'chess.js'
import { dailyPuzzle, getPuzzle, pickPuzzle, ratingChange, startingRating, themePool, usePuzzles } from '@/store/puzzles'
import { puzzleThemes, puzzles, type PuzzleTheme } from './puzzles.data'

describe('puzzle data', () => {
  test('covers every theme across the rating range', () => {
    expect(puzzles.length).toBeGreaterThanOrEqual(30)
    expect(new Set(puzzles.map(puzzle => puzzle.id)).size).toBe(puzzles.length)
    expect(new Set(puzzles.map(puzzle => puzzle.fen)).size).toBe(puzzles.length)
    for (const theme of Object.keys(puzzleThemes) as PuzzleTheme[]) expect(themePool(theme).length).toBeGreaterThanOrEqual(5)
    expect(puzzles[0].rating).toBeLessThan(700)
    expect(puzzles.at(-1)?.rating).toBeGreaterThan(2100)
    expect(puzzles.map(puzzle => puzzle.rating)).toEqual(puzzles.map(puzzle => puzzle.rating).sort((a, b) => a - b))
  })
  for (const puzzle of puzzles) {
    test(`${puzzle.id} has a legal position and solution`, () => {
      const game = new Chess(puzzle.fen)
      expect(game.fen()).toBe(puzzle.fen)
      const [from, to] = [puzzle.last.slice(0, 2), puzzle.last.slice(2)] as Square[]
      expect(game.get(from)).toBeUndefined()
      expect(game.get(to)?.color).toBe(game.turn() === 'w' ? 'b' : 'w')
      expect(puzzle.solution.length % 2).toBe(1)
      const queen = puzzle.solution.map(san => {
        expect(game.isGameOver()).toBe(false)
        const move = game.move(san)
        expect(move.san).toBe(san)
        return move
      }).some((move, index, line) => index % 2 === 0 && move.piece === 'q' && line[index + 1]?.captured === 'q' && line[index + 1].to === move.to)
      const mates = { mateIn1: 1, mateIn2: 3, mateIn3: 5 }
      for (const [theme, length] of Object.entries(mates)) {
        if (puzzle.themes.includes(theme as PuzzleTheme)) {
          expect(puzzle.solution).toHaveLength(length)
          expect(game.isCheckmate()).toBe(true)
        }
      }
      if (puzzle.themes.includes('backRankMate')) expect(game.isCheckmate()).toBe(true)
      if (puzzle.themes.includes('queenSacrifice')) expect(queen).toBe(true)
    })
  }
})

describe('puzzle store', () => {
  const state = () => usePuzzles.getState()
  beforeEach(() => state().reset())

  test('rating follows Elo and hints reduce the gain', () => {
    expect(ratingChange(1000, 1000, true)).toBe(16)
    expect(ratingChange(1000, 1000, false)).toBe(-16)
    expect(ratingChange(1000, 1000, true, true)).toBe(4)
    expect(ratingChange(1000, 1600, true)).toBeGreaterThan(ratingChange(1000, 700, true))
  })
  test('a puzzle counts once, and replays earn nothing', () => {
    const { id } = getPuzzle(state().currentId)
    state().solve()
    const { rating } = state()
    expect(rating).toBeGreaterThan(startingRating)
    state().solve()
    state().fail()
    expect(state()).toMatchObject({ rating, streak: 1, bestStreak: 1, solved: [id], attempts: 1 })
    state().open(id)
    state().solve()
    expect(state()).toMatchObject({ rating, streak: 2, solved: [id], lastChange: 0 })
  })
  test('failing and skipping end the streak, but only failing costs rating', () => {
    state().solve(); state().next()
    const { rating } = state()
    state().skip()
    expect(state()).toMatchObject({ rating, streak: 0, bestStreak: 1, skipped: 1 })
    state().fail()
    expect(state().rating).toBeLessThan(rating)
    state().solve()
    expect(state().streak).toBe(0)
  })
  test('theme filter serves matching puzzles', () => {
    state().setTheme('skewer')
    for (let index = 0; index < 10; index++) {
      expect(getPuzzle(state().currentId).themes).toContain('skewer')
      state().next()
    }
  })
  test('picks unsolved puzzles near the rating, then falls back to solved ones', () => {
    const all = puzzles.map(puzzle => puzzle.id)
    expect(Math.abs(pickPuzzle('all', 1500, []).rating - 1500)).toBeLessThan(60)
    expect(pickPuzzle('all', 1000, all.slice(1)).id).toBe(all[0])
    expect(pickPuzzle('all', 1000, all, all[0]).id).not.toBe(all[0])
  })
  test('daily puzzle is stable and visits every puzzle once per cycle', () => {
    expect(dailyPuzzle('2026-12-26')).toBe(dailyPuzzle('2026-12-26'))
    const days = puzzles.map((_, index) => new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10))
    expect(new Set(days.map(day => dailyPuzzle(day).id)).size).toBe(puzzles.length)
  })
  test('rush ends on three strikes and leaves the rating alone', () => {
    state().startRush(3, 0)
    state().solve(); state().nextRush()
    for (let strike = 0; strike < 3; strike++) { state().fail(); state().nextRush() }
    expect(state().rush).toMatchObject({ status: 'finished', reason: 'strikes', score: 1, strikes: 3, record: true })
    expect(state()).toMatchObject({ rating: startingRating, streak: 0, rushBest: { 3: 1, 5: 0 } })
  })
  test('rush ends on time and ignores late answers', () => {
    state().startRush(5, 0)
    state().checkRush(299_999)
    expect(state().rush?.status).toBe('running')
    state().checkRush(300_000)
    state().solve()
    expect(state().rush).toMatchObject({ status: 'finished', reason: 'time', score: 0, record: false })
  })
  test('rush never repeats a puzzle and ends when all are solved', () => {
    state().startRush(5, 0)
    const seen = new Set<string>()
    while (state().rush?.status === 'running') {
      expect(seen.has(state().currentId)).toBe(false)
      seen.add(state().currentId)
      state().solve(); state().nextRush()
    }
    expect(state().rush).toMatchObject({ reason: 'cleared', score: puzzles.length })
  })
})
