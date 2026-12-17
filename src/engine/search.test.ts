import { expect, test } from 'bun:test'
import { Chess } from 'chess.js'
import { estimatedAccuracy, MATE, search } from './search'

test('engine chooses a legal move without mutating the searched game', () => {
  const game = new Chess()
  game.move('e4')
  const fen = game.fen()
  const result = search(game, 2, 220)
  expect(game.fen()).toBe(fen)
  expect(game.history()).toEqual(['e4'])
  expect(result.move).not.toBeNull()
  const move = result.move
  if (move) expect(() => game.move(move)).not.toThrow()
})
test('engine finds checkmate in one and reports terminal positions', () => {
  const game = new Chess()
  for (const move of ['f3', 'e5', 'g4']) game.move(move)
  const result = search(game, 1, 350)
  expect(result.score).toBeLessThan(-MATE + 10)
  expect(result.move).not.toBeNull()
  if (result.move) game.move(result.move)
  expect(game.isCheckmate()).toBe(true)
  expect(search(game)).toEqual({ move: null, score: -MATE })
})
test('accuracy estimate penalizes losses for the correct color', () => {
  expect(estimatedAccuracy([0, 0, 0], 'w')).toEqual({ w: 100, b: 100 })
  expect(estimatedAccuracy([0, 250], 'b').b).toBeLessThan(100)
})
