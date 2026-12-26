import { describe, expect, test } from 'bun:test'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { openings } from '@/data/openings'
import { identifyOpening, matchOpening, nextBookMoves, searchOpenings } from './openings'

const line = (moves: string) => moves.split(' ')
const identify = (moves: string) => identifyOpening(DEFAULT_POSITION, line(moves))

describe('opening catalog', () => {
  test('has at least 150 complete entries', () => {
    expect(openings.length).toBeGreaterThanOrEqual(150)
    for (const opening of openings) {
      expect(opening.eco).toMatch(/^[A-E]\d{2}$/)
      expect(opening.name.startsWith(opening.family)).toBe(true)
      expect(opening.plan.length).toBeGreaterThan(10)
      expect(opening.ideas.length).toBeGreaterThanOrEqual(2)
    }
  })
  test('every line is legal, canonical SAN and reaches its own position', () => {
    const positions = new Map<string, string>()
    for (const opening of openings) {
      const game = new Chess()
      for (const san of opening.moves) expect(game.move(san).san).toBe(san)
      const key = game.fen().split(' ').slice(0, 4).join(' ')
      expect(positions.get(key)).toBeUndefined()
      positions.set(key, opening.name)
      expect(identifyOpening(DEFAULT_POSITION, opening.moves)).toBe(opening)
    }
  })
})

describe('identifyOpening', () => {
  test('keeps the deepest match once the game leaves book', () => {
    expect(identify('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 h6 h3')?.name).toBe('Ruy Lopez: Morphy Defense')
    expect(matchOpening(DEFAULT_POSITION, line('e4 c5 h4 h5'))?.ply).toBe(2)
  })
  test('recognizes transpositions', () => {
    expect(identify('c4 Nf6 Nc3 e6 d4 Bb4')?.name).toBe('Nimzo-Indian Defense')
    expect(identify('d4 e6 e4')?.name).toBe('French Defense: Normal Variation')
  })
  test('accepts annotated moves and stops at illegal ones', () => {
    expect(identify('e4! c5?!')?.name).toBe('Sicilian Defense')
    expect(identify('e4 e4')?.name).toBe('King’s Pawn Game')
  })
  test('returns null for no moves and custom positions', () => {
    expect(identifyOpening(DEFAULT_POSITION, [])).toBeNull()
    expect(identifyOpening('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', ['e4'])).toBeNull()
  })
})

describe('nextBookMoves', () => {
  test('ranks first moves by catalog lines', () => {
    const moves = nextBookMoves([])
    expect(moves.slice(0, 2).map(move => move.san).sort()).toEqual(['d4', 'e4'])
    expect(moves.map(move => move.lines)).toEqual(moves.map(move => move.lines).sort((a, b) => b - a))
  })
  test('names the opening each move reaches', () => {
    const replies = nextBookMoves(['e4'])
    expect(replies.find(move => move.san === 'c5')?.family).toBe('Sicilian Defense')
    expect(replies.find(move => move.san === 'e6')?.opening.eco).toBe('C00')
  })
  test('only suggests legal moves, and none outside the book', () => {
    for (const opening of openings) {
      const legal = new Chess()
      opening.moves.slice(0, 5).forEach(san => legal.move(san))
      for (const { san } of nextBookMoves(opening.moves.slice(0, 5))) expect(legal.moves()).toContain(san)
    }
    expect(nextBookMoves(['a4', 'h5'])).toEqual([])
    expect(nextBookMoves(['e5'])).toEqual([])
  })
})

describe('searchOpenings', () => {
  test('finds names without accents, ECO codes and move orders', () => {
    expect(searchOpenings('grunfeld')[0].name).toBe('Grünfeld Defense')
    expect(searchOpenings("king's gambit")[0].name).toBe('King’s Gambit')
    expect(searchOpenings('c51')[0].name).toBe('Italian Game: Evans Gambit')
    expect(searchOpenings('1. e4 e5 2. Nf3 Nc6 3. Bb5')[0].name).toBe('Ruy Lopez')
  })
  test('handles empty, limited and unmatched queries', () => {
    expect(searchOpenings('')).toEqual(openings)
    expect(searchOpenings('sicilian', 3)).toHaveLength(3)
    expect(searchOpenings('zzzz')).toEqual([])
  })
})
