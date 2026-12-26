import { describe, expect, test } from 'bun:test'
import { Chess } from 'chess.js'
import { Board, uci } from './board'
import { classifyMove, moveAccuracy, reviewFacts, winProbability, type PlyFacts } from './classify'
import { reviewGame, sacrificed } from './review'
import { MATE, drain } from './search'
import { TranspositionTable } from './tt'

const facts = (change: Partial<PlyFacts> = {}): PlyFacts => ({
  color: 'w', san: 'Nf3', uci: 'g1f3', scoreBefore: 0, scoreAfter: 0, bestMove: { from: 'e2', to: 'e4' }, bestUci: 'e2e4', bestSan: 'e4',
  pv: ['e4'], secondScore: 0, inBook: false, sacrificed: 0, recapture: false, ...change,
})
const best = { uci: 'e2e4', san: 'e4' }
const label = (change: Partial<PlyFacts>, gift = 0) => classifyMove(facts(change), gift).label

describe('win probability', () => {
  test('is monotonic from being mated to mating, and symmetric', () => {
    const scores = [-MATE, -MATE + 1, -MATE + 40, -2000, -300, -50, 0, 50, 300, 2000, MATE - 40, MATE - 1, MATE]
    const chances = scores.map(winProbability)
    for (let index = 1; index < chances.length; index++) expect(chances[index]).toBeGreaterThanOrEqual(chances[index - 1])
    expect(chances[4]).toBeLessThan(chances[5])
    expect(winProbability(0)).toBe(50)
    expect(winProbability(MATE)).toBeCloseTo(100)
    expect(winProbability(250) + winProbability(-250)).toBeCloseTo(100)
  })
  test('accuracy falls as more is given away', () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 1)
    expect(moveAccuracy(5)).toBeGreaterThan(moveAccuracy(20))
    expect(moveAccuracy(100)).toBe(0)
  })
})

describe('labels', () => {
  test('grade ordinary moves by winning chances lost', () => {
    expect(label(best)).toBe('best')
    expect(label({ scoreAfter: -10 })).toBe('excellent')
    expect(label({ scoreAfter: -40 })).toBe('good')
    expect(label({ scoreAfter: -80 })).toBe('inaccuracy')
    expect(label({ scoreAfter: -160 })).toBe('mistake')
    expect(label({ scoreAfter: -400 })).toBe('blunder')
  })
  test('judge Black from Black’s side', () => {
    expect(label({ color: 'b', scoreAfter: 400 })).toBe('blunder')
    expect(label({ color: 'b', scoreAfter: -400 })).toBe('excellent')
  })
  test('book takes precedence', () => expect(label({ inBook: true, scoreAfter: -40 })).toBe('book'))
  test('great needs a wide gap, a real choice and a playable result', () => {
    const critical = { ...best, scoreBefore: 200, scoreAfter: 200, secondScore: -100 }
    expect(label(critical)).toBe('great')
    expect(label({ ...critical, secondScore: 150 })).toBe('best')
    expect(label({ ...critical, secondScore: null })).toBe('best')
    expect(label({ ...critical, recapture: true })).toBe('best')
    expect(label({ ...critical, scoreBefore: -400, scoreAfter: -400, secondScore: -1200 })).toBe('best')
  })
  test('brilliant needs a sound sacrifice in a game not already won', () => {
    const sacrifice = { ...best, scoreBefore: 250, scoreAfter: 250, secondScore: 50, sacrificed: 320 }
    expect(label(sacrifice)).toBe('brilliant')
    expect(label({ ...sacrifice, uci: 'g1f3' })).toBe('brilliant')
    expect(label({ ...sacrifice, sacrificed: 100 })).not.toBe('brilliant')
    expect(label({ ...sacrifice, secondScore: 1200, scoreBefore: 1400, scoreAfter: 1400 })).toBe('best')
    expect(label({ ...sacrifice, uci: 'g1f3', scoreAfter: -200 })).toBe('blunder')
  })
  test('miss is an unpunished error; falling further behind is a blunder', () => {
    const gift = winProbability(400) - 50
    expect(label({ scoreBefore: 400, scoreAfter: 0 }, gift)).toBe('miss')
    expect(label({ scoreBefore: 400, scoreAfter: 0 }, 0)).toBe('blunder')
    expect(label({ scoreBefore: 400, scoreAfter: -400 }, gift)).toBe('blunder')
  })
})

test('review totals, key moments and accuracy line up', () => {
  const review = reviewFacts([
    facts({ inBook: true }),
    facts({ color: 'b', scoreAfter: 500 }),
    facts({ scoreBefore: 500, scoreAfter: 0 }),
    facts({ color: 'b', ...best }),
  ], [0, 0, 500, 0, 0])
  expect(review.classifications.map(move => move.label)).toEqual(['book', 'blunder', 'miss', 'best'])
  expect(review.counts.w).toMatchObject({ book: 1, miss: 1, blunder: 0 })
  expect(review.counts.b).toMatchObject({ blunder: 1, best: 1 })
  expect(review.keyMoments).toEqual([2, 3])
  expect(review.evalSeries[2]).toEqual({ ply: 2, score: 500, winPct: 86.3 })
  expect(review.accuracy.w).toBeLessThan(90)
  expect(reviewFacts([], [0]).accuracy).toEqual({ w: null, b: null })
})

test('sacrifice detection nets captures against what can be taken back', () => {
  const net = (fen: string, move: string) => {
    const board = new Board(fen)
    return sacrificed(board, board.legalMoves().find(other => uci(other) === move) as number)
  }
  expect(net('r1bqk2r/ppppnppp/8/8/8/3B4/PPP2PPP/RNBQK2R w KQkq - 0 1', 'd3h7')).toBe(230)
  expect(net('4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1', 'd1d5')).toBe(180)
  expect(net(new Chess().fen(), 'g1f3')).toBe(0)
})

describe('full game review', () => {
  const review = (line: string) => {
    const game = new Chess()
    line.split(' ').forEach(move => game.move(move))
    return drain(reviewGame(new Chess().fen(), game.history({ verbose: true }), { depth: 7, budget: 1000, table: new TranspositionTable(17) }))
  }
  test('explains Scholar’s Mate', () => {
    const result = review('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#')
    expect(result.score).toBe(MATE)
    expect(result.evalSeries).toHaveLength(8)
    expect(result.classifications.slice(0, 3).map(move => move.label)).toEqual(['book', 'book', 'book'])
    const blunder = result.classifications[5]
    expect(blunder).toMatchObject({ ply: 6, color: 'b', san: 'Nf6', label: 'blunder' })
    expect(blunder.explanation).toContain('allows a forced mate')
    expect(['best', 'great']).toContain(result.classifications[6].label)
    expect(result.keyMoments).toContain(6)
    expect(result.accuracy.w ?? 0).toBeGreaterThan(result.accuracy.b ?? 100)
  })
  test('spots the brilliant Légal Trap sacrifice', () => {
    const result = review('e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#')
    expect(result.classifications[8]).toMatchObject({ san: 'Nxe5', label: 'brilliant' })
    expect(result.classifications[9]).toMatchObject({ san: 'Bxd1', label: 'blunder' })
  })
})
