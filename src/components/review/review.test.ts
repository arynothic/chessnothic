import { describe, expect, test } from 'bun:test'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { accuracyOf, feedback, quickLook, refineScores, reviewMoves, scoreLabel, toSan, winPercent } from './review'

const play = (moves: string, start = DEFAULT_POSITION) => {
  const game = new Chess(start)
  moves.split(' ').forEach(san => game.move(san))
  return game.history({ verbose: true })
}

describe('scores', () => {
  test('converts to percentages and labels', () => {
    expect(winPercent(0)).toBe(50)
    expect(winPercent(200) + winPercent(-200)).toBeCloseTo(100)
    expect(winPercent(-29997)).toBe(0)
    expect([0, 3, -4, 130, -250, 29999, -29997, 30000, -30000].map(score => scoreLabel(score)))
      .toEqual(['0.0', '0.0', '0.0', '+1.3', '−2.5', 'M1', '−M2', '1–0', '0–1'])
    expect(scoreLabel(0, -3)).toBe('−M3')
  })
  test('reads SAN and UCI lines up to the first illegal move', () => {
    expect(toSan(DEFAULT_POSITION, ['e2e4', 'e7e5', 'Nf3', 'e8e1'])).toEqual(['e4', 'e5', 'Nf3'])
    expect(toSan('nonsense', ['e4'])).toEqual([])
  })
})

describe('reviewMoves', () => {
  test('labels book moves, blunders and mates for the right side', () => {
    const history = play('f3 e5 g4 Qh4#')
    const moves = reviewMoves({ start: DEFAULT_POSITION, history, scores: [30, -40, -40, -29999, -30000], bestMoves: ['e4', 'e5', 'd3', 'Qh4#'] })
    expect(moves.map(move => move.classification)).toEqual(['inaccuracy', 'best', 'blunder', 'best'])
    expect(moves[2]).toMatchObject({ color: 'w', bestSan: 'd3' })
    expect(feedback(moves[2])).toContain('d3 was stronger')
    const accuracy = accuracyOf(moves)
    expect(accuracy.b).toBeGreaterThan(99)
    expect(accuracy.w).toBeLessThan(60)
    const book = reviewMoves({ start: DEFAULT_POSITION, history: play('e4 c5 Nf3'), scores: [20, 20, 30, 25] })
    expect(book.map(move => move.classification)).toEqual(['book', 'book', 'book'])
  })
  test('finds a miss after an opponent’s error', () => {
    const history = play('a3 h6 a4 h5')
    const moves = reviewMoves({ start: DEFAULT_POSITION, history, scores: [0, 0, 400, 50, 50], bestMoves: [null, 'e5', 'e4', null] })
    expect(moves[1].classification).toBe('blunder')
    expect(moves[2].classification).toBe('miss')
  })
  test('needs a real sacrifice for brilliant, and engine data', () => {
    // Bxh7+ gives up the bishop to the king.
    const start = 'r1bq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1'
    const input = { start, history: play('Bxh7+', start), scores: [150, 160], bestMoves: ['Bxh7+'] }
    expect(reviewMoves(input)[0].classification).toBe('brilliant')
    expect(reviewMoves({ ...input, estimated: true })[0].classification).toBe('best')
    expect(reviewMoves({ ...input, history: play('O-O', start), bestMoves: ['e1g1'] })[0].classification).toBe('best')
  })
  test('uses the second-best score for great moves and prefers given labels', () => {
    const start = '4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1'
    const input = { start, history: play('Nxd5', start), scores: [300, 300], bestMoves: ['e3d5'], secondScores: [-600] }
    expect(reviewMoves(input)[0].classification).toBe('great')
    expect(reviewMoves({ ...input, classifications: ['good'] })[0].classification).toBe('good')
  })
})

test('quickLook sees mates, hanging pieces and finished games', () => {
  expect(quickLook('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')).toEqual({ score: 29999, lines: [{ score: 29999, moves: ['Ra8#'] }] })
  expect(quickLook('4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1', 3).lines.map(line => line.moves[0])[0]).toBe('Nxd5')
  const mated = play('f3 e5 g4 Qh4#').at(-1)?.after ?? ''
  expect(quickLook(mated)).toEqual({ score: -30000, lines: [] })
})

test('refineScores recognizes a sacrifice that forces mate', () => {
  const history = play('Qb8+ Nxb8 Rd8#', '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16')
  const looks = [history[0].before, ...history.map(move => move.after)].map(fen => quickLook(fen))
  const best = looks.slice(0, -1).map(look => look.lines[0]?.moves[0])
  const scores = refineScores(looks.map(look => look.score), best, history)
  expect(scores[1]).toBeGreaterThan(29000)
  expect(reviewMoves({ start: history[0].before, history, scores, bestMoves: best, estimated: true })[0].loss).toBe(0)
})
