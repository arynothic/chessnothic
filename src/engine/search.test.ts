import { describe, expect, test } from 'bun:test'
import { Chess } from 'chess.js'
import { Board, uci, wire } from './board'
import { bots } from './bots'
import { evaluateBoard } from './eval'
import { bookLines, bookMoves, pickBookMove } from './openingBook'
import { analyse, chooseLine, drain, estimatedAccuracy, evaluate, evaluationLabel, MATE, replay, search, type EngineLine } from './search'
import { EXACT, LOWER, TranspositionTable, UPPER } from './tt'

const START = new Chess().fen()
const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'
const run = (fen: string, depth: number, multiPv = 1, table = new TranspositionTable(16)) =>
  drain(analyse(new Board(fen), { depth, budget: Infinity, multiPv, table }))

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

describe('board', () => {
  function perft(board: Board, depth: number): number {
    if (!depth) return 1
    const moves: number[] = []
    board.generate(moves, 0)
    let count = 0
    for (const move of moves) if (board.make(move)) { count += perft(board, depth - 1); board.unmake(move) }
    return count
  }
  test.each([
    [START, 4, 197281],
    [KIWIPETE, 3, 97862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
  ])('generates every legal move from %s', (fen, depth, count) => {
    const board = new Board(fen)
    const before = [board.low, board.high, board.pawns, board.mg, board.eg, board.phase]
    expect(perft(board, depth)).toBe(count)
    expect([board.low, board.high, board.pawns, board.mg, board.eg, board.phase]).toEqual(before)
  })
  test('writes the same SAN as chess.js', () => {
    for (const fen of [KIWIPETE, '8/8/8/2N1N3/8/2N5/8/K6k w - - 0 1', 'k7/6P1/8/8/3pP3/8/8/K7 b - e3 0 1', 'R6R/8/8/8/8/8/8/K1k4R w - - 0 1']) {
      const board = new Board(fen)
      expect(board.legalMoves().map(move => board.san(move)).sort()).toEqual(new Chess(fen).moves().sort())
    }
  })
  test('hashes transpositions alike and distinguishes castling rights', () => {
    const play = (line: string) => {
      const game = new Chess()
      line.split(' ').forEach(move => game.move(move))
      return replay(START, game.history({ verbose: true }))
    }
    const a = play('e4 e5 Nf3 Nc6'), b = play('Nf3 Nc6 e4 e5')
    expect([a.low, a.high]).toEqual([b.low, b.high])
    const c = play('e4 e5 Nf3 Nc6 Ke2 Ke7 Ke1 Ke8')
    expect(c.low).not.toBe(a.low)
  })
  test('static exchange evaluation counts recaptures', () => {
    const see = (fen: string, move: string) => {
      const board = new Board(fen)
      return board.see(board.legalMoves().find(other => uci(other) === move) as number)
    }
    expect(see('4k3/8/3p4/4p3/8/8/4R3/4K3 w - - 0 1', 'e2e5')).toBe(-400)
    expect(see('4k3/8/8/4p3/8/8/4R3/4K3 w - - 0 1', 'e2e5')).toBe(100)
  })
})

describe('evaluation', () => {
  test('is symmetric', () => {
    expect(evaluate(new Chess())).toBe(0)
    const mirror = (fen: string) => {
      const [rows, side, castling] = fen.split(' ')
      const swap = (text: string) => text.replace(/[a-z]/gi, char => char === char.toLowerCase() ? char.toUpperCase() : char.toLowerCase())
      return `${swap(rows).split('/').reverse().join('/')} ${side === 'w' ? 'b' : 'w'} ${swap(castling)} - 0 1`
    }
    for (const fen of [KIWIPETE, '8/5k2/3p4/1p1Pp2p/pP2Pp1P/P4P1K/8/8 b - - 99 50', '4k3/2p5/8/8/3P4/8/5R2/4K3 w - - 0 1']) {
      expect(evaluateBoard(new Board(mirror(fen)))).toBe(-evaluateBoard(new Board(fen)))
    }
  })
  test('rewards passed pawns and punishes doubled ones', () => {
    const score = (fen: string) => evaluateBoard(new Board(fen))
    expect(score('4k3/p7/8/3P4/8/8/8/4K3 w - - 0 1')).toBeGreaterThan(score('4k3/2p5/8/3P4/8/8/8/4K3 w - - 0 1'))
    expect(score('4k3/8/8/8/8/3P4/2P5/4K3 w - - 0 1')).toBeGreaterThan(score('4k3/8/8/8/8/2P5/2P5/4K3 w - - 0 1'))
  })
})

describe('search', () => {
  test.each([
    ['back rank', '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8#', 1],
    ['queen sacrifice', '2rr3k/pp3pp1/1nnqbN1p/3pN3/2pP4/2P3Q1/PPB4P/R4RK1 w - - 0 1', 'Qg6', 3],
    ['smothered corner', 'r1bq2rk/pp3pbp/2p1p1pQ/7P/3P4/2PB1N2/PP3PPR/2KR4 w - - 0 1', 'Qxh7+', 3],
    ['as Black', '5k2/6pp/p1qN4/1p1p4/3P4/2PKP2Q/PP3r2/3R4 b - - 0 1', 'Qc4+', 3],
  ])('finds the forced mate: %s', (_, fen, san, plies) => {
    const result = run(fen, 8)
    expect(result.lines?.[0].san[0]).toBe(san)
    expect(MATE - Math.abs(result.score)).toBe(plies)
    expect(result.lines?.[0].sanLine).toEndWith('#')
    expect(evaluationLabel(result.score)).toEndWith(`M${Math.ceil(plies / 2)}`)
  })
  test('scores stalemate, bare kings, fifty moves and repetition as draws', () => {
    expect(run('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 3)).toEqual({ move: null, score: 0 })
    expect(run('7k/8/6K1/8/8/8/8/8 b - - 0 1', 3).score).toBe(0)
    expect(run('7k/8/6K1/8/8/8/8/R7 b - - 100 90', 3).score).toBe(0)
    const game = new Chess()
    for (const move of 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8'.split(' ')) game.move(move)
    expect(search(game, 3)).toEqual({ move: null, score: 0 })
  })
  test('avoids stalemating a lost opponent and takes a perpetual when losing', () => {
    const winning = run('7k/8/5K2/6Q1/8/8/8/8 w - - 0 1', 6)
    expect(winning.score).toBeGreaterThan(MATE - 10)
    expect(run('6k1/6p1/8/7Q/8/8/6PK/qr6 w - - 0 1', 8).score).toBe(0)
  })
  test('returns distinct MultiPV lines, best first, with playable continuations', () => {
    for (const fen of [START, KIWIPETE, KIWIPETE.replace(' w ', ' b ')]) {
      const { lines = [], score, move } = run(fen, 6, 3)
      expect(lines).toHaveLength(3)
      expect(new Set(lines.map(line => line.uci)).size).toBe(3)
      const sign = fen.includes(' w ') ? 1 : -1
      expect(lines.map(line => sign * line.score)).toEqual(lines.map(line => sign * line.score).sort((a, b) => b - a))
      expect(lines[0].score).toBe(score)
      expect(lines[0].bestMove).toEqual(move as NonNullable<typeof move>)
      for (const line of lines) {
        const game = new Chess(fen)
        for (const san of line.san) expect(game.move(san).san).toBe(san)
        expect(line.sanLine).toBe(line.san.join(' '))
      }
    }
    expect(run('1r5k/8/8/8/8/8/8/K7 w - - 0 1', 4, 3).lines).toHaveLength(1)
  })
  test('streams every depth, and sliced searches reach the same depth', () => {
    const depths: number[] = []
    let pauses = 0
    const search = analyse(new Board(KIWIPETE), { depth: 7, budget: Infinity, slice: 2, table: new TranspositionTable(16) })
    for (;;) {
      const step = search.next()
      if (step.value?.depth) depths.push(step.value.depth)
      else pauses++
      if (step.done) break
    }
    expect(depths).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(pauses).toBeGreaterThan(0)
  })
  test('stops within its time budget', () => {
    const begin = performance.now()
    drain(analyse(new Board(KIWIPETE), { depth: 40, budget: 100, table: new TranspositionTable(16) }))
    expect(performance.now() - begin).toBeLessThan(400)
  })
  test('mate scores agree with a cold and a warm table', () => {
    const table = new TranspositionTable(16)
    const fen = '2rr3k/pp3pp1/1nnqbN1p/3pN3/2pP4/2P3Q1/PPB4P/R4RK1 w - - 0 1'
    const cold = run(fen, 8, 1, table), warm = run(fen, 8, 1, table)
    expect(warm.score).toBe(cold.score)
    expect(warm.move).toEqual(cold.move)
  })
})

describe('transposition table', () => {
  test('returns what was stored and rebases mate scores by ply', () => {
    const table = new TranspositionTable(4)
    table.store(5, 9, 77, 42, 6, LOWER, 3)
    const slot = table.find(5, 9)
    expect([table.move(slot), table.score(slot, 8), table.depth(slot), table.bound(slot)]).toEqual([77, 42, 6, LOWER])
    table.store(6, 9, 1, MATE - 10, 6, EXACT, 4)
    expect(table.score(table.find(6, 9), 2)).toBe(MATE - 8)
    table.store(7, 9, 1, -MATE + 10, 6, EXACT, 4)
    expect(table.score(table.find(7, 9), 2)).toBe(-MATE + 8)
  })
  test('is bounded, rejects colliding keys and keeps deeper entries', () => {
    const table = new TranspositionTable(4)
    expect(table.size).toBe(16)
    table.store(1, 1, 11, 0, 9, LOWER, 0)
    expect(table.find(17, 1)).toBe(-1)
    expect(table.find(1, 2)).toBe(-1)
    table.store(17, 1, 22, 0, 2, UPPER, 0)
    expect(table.find(1, 1)).not.toBe(-1)
    table.age()
    table.store(17, 1, 22, 0, 2, UPPER, 0)
    expect(table.find(17, 1)).not.toBe(-1)
    table.clear()
    expect(table.find(17, 1)).toBe(-1)
  })
})

describe('opening book', () => {
  test('contains only legal lines and offers varied first moves', () => {
    for (const { moves } of bookLines) {
      const game = new Chess()
      for (const san of moves) expect(game.move(san).san).toBe(san)
    }
    const board = new Board(START)
    const first = bookMoves(board).map(({ move }) => uci(move)).sort()
    expect(first).toEqual(['c2c4', 'd2d4', 'e2e4', 'g1f3'])
  })
  test('recognises transpositions, honours preferences and ends out of book', () => {
    const at = (...sans: string[]) => {
      const game = new Chess()
      sans.forEach(san => game.move(san))
      return replay(START, game.history({ verbose: true }))
    }
    expect(bookMoves(at('Nf3', 'Nc6', 'e4', 'e5')).length).toBeGreaterThan(2)
    expect(pickBookMove(at('a4', 'h5'))).toBeNull()
    const kings = (preferred: string[]) => {
      const board = at('e4', 'e5')
      return Array.from({ length: 200 }, (_, index) => pickBookMove(board, preferred, () => index / 200))
        .filter(move => move !== null && uci(move) === 'f2f4').length
    }
    expect(kings(['King’s Gambit'])).toBeGreaterThan(kings([]))
  })
})

describe('bots', () => {
  test('form an ascending ladder of distinct personalities with Atlas second', () => {
    expect(bots).toHaveLength(10)
    expect(bots[1].name).toBe('Atlas')
    expect(new Set(bots.map(bot => bot.name)).size).toBe(10)
    expect(bots.map(bot => bot.rating)).toEqual(bots.map(bot => bot.rating).sort((a, b) => a - b))
    for (const bot of bots) for (const opening of bot.openings ?? []) expect(bookLines.some(({ name }) => name.includes(opening))).toBe(true)
  })
  test('variety only picks moves close to the best, and aggression favours forcing ones', () => {
    const line = (san: string, score: number): EngineLine => ({ score, depth: 1, nodes: 1, nps: 1, bestMove: wire(0), uci: san, san: [san], sanLine: san })
    const lines = [line('Nf3', 40), line('Bxf7+', 30), line('a3', -400)]
    expect(chooseLine(lines, 'w', 1).uci).toBe('Nf3')
    const picks = (aggression: number) => Array.from({ length: 100 }, (_, index) => chooseLine(lines, 'w', 3, aggression, () => index / 100).uci)
    expect(picks(0)).not.toContain('a3')
    expect(picks(60).filter(san => san === 'Bxf7+').length).toBeGreaterThan(picks(0).filter(san => san === 'Bxf7+').length)
  })
})
