import { describe, expect, test } from 'bun:test'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { detectOpening, gameAt, initialFen, positionOf, readGame, resultOf, squareAt, timeoutResult } from './chess'
import { finishedPgn, isArchivedGame } from './archive'

describe('rules and notation', () => {
  test('rejects illegal moves and records legal moves in SAN', () => {
    const game = new Chess()
    expect(() => game.move({ from: 'e2', to: 'e5' })).toThrow()
    expect(game.move({ from: 'e2', to: 'e4' }).san).toBe('e4')
  })
  test('castles, captures en passant, and underpromotes', () => {
    const castle = readGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'FEN')
    expect(castle.move('O-O').isKingsideCastle()).toBe(true)
    expect(castle.get('f1')?.type).toBe('r')
    const enPassant = readGame('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'FEN')
    expect(enPassant.move('exd6').isEnPassant()).toBe(true)
    expect(enPassant.get('d5')).toBeUndefined()
    const promotion = readGame('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'FEN')
    expect(promotion.move({ from: 'a7', to: 'a8', promotion: 'n' }).san).toBe('a8=N')
    expect(resultOf(promotion)?.title).toBe('Insufficient material')
  })
  test('round-trips PGN and FEN and detects the deepest known opening', () => {
    const game = readGame('[Event "Test"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 *', 'PGN')
    const history = game.history({ verbose: true })
    expect(initialFen(game, history)).toBe(DEFAULT_POSITION)
    expect(detectOpening(DEFAULT_POSITION, history, 5)?.[2]).toBe('Italian Game')
    expect(readGame(game.pgn(), 'PGN').fen()).toBe(game.fen())
    expect(readGame(game.fen(), 'FEN').fen()).toBe(game.fen())
    expect(gameAt(DEFAULT_POSITION, history, 2).history()).toEqual(['e4', 'e5'])
    expect(() => readGame('not-a-fen', 'FEN')).toThrow()
    expect(() => readGame('1. e9 *', 'PGN')).toThrow()
  })
  test('adjudicates mate, stalemate, repetition, fifty moves and timeout', () => {
    const mate = readGame('1. f3 e5 2. g4 Qh4# 0-1', 'PGN')
    expect(resultOf(mate)).toEqual({ title: 'Checkmate', winner: 'b' })
    expect(resultOf(new Chess('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1'))?.title).toBe('Stalemate')
    const repeat = readGame('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 *', 'PGN')
    expect(resultOf(repeat)?.title).toBe('Threefold repetition')
    expect(resultOf(new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 100 80'))?.title).toBe('50-move rule')
    expect(timeoutResult(new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), 'w').winner).toBeUndefined()
  })
  test('maps every board square back to its grid index in both orientations', () => {
    for (const color of ['w', 'b'] as const) for (let index = 0; index < 64; index++) {
      const { x, y } = positionOf(squareAt(index, color), color)
      expect(y * 8 + x).toBe(index)
    }
  })
  test('exports a completed archival PGN with no mutation of the live headers', () => {
    const game = readGame('1. e4 *', 'PGN')
    const original = game.getHeaders()
    const pgn = finishedPgn(game, { title: 'Resignation', winner: 'w' }, { white: 'Player', black: 'Atlas' }, '600+0')
    expect(readGame(pgn, 'PGN').getHeaders()).toMatchObject({ Result: '1-0', Black: 'Atlas', Termination: 'Resignation' })
    expect(game.getHeaders()).toEqual(original)
    expect(isArchivedGame({ id: crypto.randomUUID(), mode: 'bot', pgn, finishedAt: new Date().toISOString() })).toBe(true)
    expect(isArchivedGame({ id: '../../games', mode: 'bot', pgn, finishedAt: new Date().toISOString() })).toBe(false)
  })
})
