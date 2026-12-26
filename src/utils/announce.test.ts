import { describe, expect, test } from 'bun:test'
import { Chess } from 'chess.js'
import { announceMove, announceSan } from './announce'

describe('spoken moves', () => {
  test.each([
    ['e4', 'Pawn to e4'],
    ['Nf3+', 'Knight to f3, check'],
    ['O-O', 'Castles kingside'],
    ['O-O-O', 'Castles queenside'],
    ['0-0-0+', 'Castles queenside, check'],
    ['exd8=Q#', 'Pawn on e takes d8, promotes to Queen, checkmate'],
    ['a8=N', 'Pawn to a8, promotes to Knight'],
    ['bxa8R', 'Pawn on b takes a8, promotes to Rook'],
    ['Nbd7', 'Knight on b to d7'],
    ['R1xa3', 'Rook on rank 1 takes a3'],
    ['Qh4xe1#', 'Queen on h4 takes e1, checkmate'],
    ['bxc3', 'Pawn on b takes c3'],
    ['Bxc3', 'Bishop takes c3'],
    ['Kd2!?', 'King to d2'],
    ['Qxf7+!!', 'Queen takes f7, check'],
    ['exd6 e.p.', 'Pawn on e takes d6 en passant'],
  ])('%s', (san, speech) => expect(announceSan(san)).toBe(speech))

  test('returns text it cannot read unchanged', () => {
    for (const text of ['', '--', 'Ne9', 'hello']) expect(announceSan(text)).toBe(text)
  })
  test('adds the side and captured piece from the move itself', () => {
    const game = new Chess()
    for (const san of ['e4', 'd5']) game.move(san)
    expect(announceMove(game.move('exd5'))).toBe('White: Pawn on e takes pawn on d5')
    expect(announceMove(game.move('Qxd5'))).toBe('Black: Queen takes pawn on d5')
    const passing = new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1')
    expect(announceMove(passing.move('exd6'))).toBe('White: Pawn on e takes pawn on d6 en passant')
  })
  test('reads every legal move in a busy position', () => {
    const game = new Chess('r3k2r/pPpp1ppp/1n2q3/4p3/2B1P1b1/2N2N2/PPPP1PpP/R3K2R w KQkq - 0 1')
    for (const san of game.moves()) expect(announceSan(san)).toMatch(/^(Pawn|Knight|Bishop|Rook|Queen|King|Castles) /)
  })
})
