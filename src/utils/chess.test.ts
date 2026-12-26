import { beforeEach, describe, expect, setSystemTime, test } from 'bun:test'
import { Chess, DEFAULT_POSITION, type Square } from 'chess.js'
import { claimableDraw, detectOpening, gameAt, gamePhases, hasMatingMaterial, initialFen, liveResult, phaseOf, pieceAfter, positionOf, readGame, resultOf, squareAt, timeoutResult } from './chess'
import { finishedPgn, isArchivedGame } from './archive'
import { presets } from './clock'
import { canOfferDraw, defaultSetup, drawClaim, premoveLimit, takebackPly, useGame, type Mode } from '@/store/game'
import { useAnnotations } from '@/store/annotations'
import { defaultPreferences, restorePreferences, usePreferences } from '@/store/preferences'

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

describe('position checks', () => {
  test('round-trips FEN fields and repairs castling rights the pieces cannot support', () => {
    for (const fen of [
      DEFAULT_POSITION, 'r3k2r/8/8/8/8/8/8/R3K2R b Kq - 12 40', '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', '8/8/8/8/8/5k2/8/5K1R w - - 99 120',
    ]) expect(readGame(fen, 'FEN').fen()).toBe(fen)
    expect(readGame('4k3/8/8/8/8/8/8/4K2R w KQkq - 3 9', 'FEN').fen()).toBe('4k3/8/8/8/8/8/8/4K2R w K - 3 9')
    expect(readGame('  4k3/8/8/8/8/8/8/4K3 w  ', 'FEN').fen()).toBe('4k3/8/8/8/8/8/8/4K3 w - - 0 1')
  })
  test('rejects a position where the king could be captured', () => {
    expect(() => readGame('4k3/4R3/8/8/8/8/8/4K3 w - - 0 1', 'FEN')).toThrow('capture the king')
    expect(readGame('4k3/4R3/8/8/8/8/8/4K3 b - - 0 1', 'FEN').isCheck()).toBe(true)
  })
  test.each([
    ['bare king', '4k3/8/8/8/8/8/8/4K3', false],
    ['lone knight against a bare king', '4k3/8/8/8/8/8/8/4KN2', false],
    ['lone knight against a queen', '3qk3/8/8/8/8/8/8/4KN2', false],
    ['lone knight against a rook', '3rk3/8/8/8/8/8/8/4KN2', true],
    ['two knights', '4k3/8/8/8/8/8/8/4KNN1', true],
    ['lone bishop against a bare king', '4k3/8/8/8/8/8/8/4KB2', false],
    ['lone bishop against a rook', '3rk3/8/8/8/8/8/8/4KB2', false],
    ['lone bishop against a pawn', '4k3/3p4/8/8/8/8/8/4KB2', true],
    ['bishops on one square color', '4k3/8/8/8/8/3B4/8/4KB2', false],
    ['bishop pair', '4k3/8/8/8/8/8/8/2B1KB2', true],
    ['bishop and knight', '4k3/8/8/8/8/8/8/4KBN1', true],
    ['opposite bishops', '2b1k3/8/8/8/8/8/8/2B1K3', true],
    ['lone pawn', '4k3/8/8/8/8/8/4P3/4K3', true],
  ])('mating material: %s', (_, board, expected) => {
    const game = new Chess(`${board} b - - 0 1`)
    expect(hasMatingMaterial(game, 'w')).toBe(expected)
    expect(timeoutResult(game, 'b').winner).toBe(expected ? 'w' : undefined)
  })
  test('separates draws that can be claimed from draws that end the game', () => {
    const game = new Chess()
    const shuffle = (rounds: number) => { for (let round = 0; round < rounds; round++) for (const san of ['Nf3', 'Nf6', 'Ng1', 'Ng8']) game.move(san) }
    const live = () => liveResult(game, DEFAULT_POSITION, game.history({ verbose: true }))
    shuffle(1)
    expect(claimableDraw(game)).toBeNull()
    shuffle(1)
    expect(claimableDraw(game)?.title).toBe('Threefold repetition')
    expect(live()).toBeNull()
    shuffle(2)
    expect(live()?.title).toBe('Fivefold repetition')
    const slow = new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 100 80')
    expect(claimableDraw(slow)?.title).toBe('50-move rule')
    expect(liveResult(slow, slow.fen(), [])).toBeNull()
    const slower = new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 150 110')
    expect(liveResult(slower, slower.fen(), [])?.title).toBe('75-move rule')
  })
  test('names the phase of a game without moving backwards', () => {
    expect(phaseOf(DEFAULT_POSITION)).toBe('Opening')
    expect(phaseOf('r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 14')).toBe('Middlegame')
    expect(phaseOf('4k3/pppp4/8/8/8/8/PPPP4/R3K3 w - - 0 5')).toBe('Endgame')
    const pawn = new Chess('q3k3/1P6/8/8/8/8/8/R3K2R w - - 0 30')
    const start = pawn.fen()
    pawn.move('bxa8=Q+')
    expect(gamePhases(start, pawn.history({ verbose: true }))).toEqual(['Endgame', 'Endgame'])
  })
})

const at = (move: string) => ({ from: move.slice(0, 2) as Square, to: move.slice(2, 4) as Square, promotion: move[4] })
const store = () => useGame.getState()
const sans = () => store().history.map(move => move.san)
function begin(mode: Mode, side: 'w' | 'b' = 'w', fen = DEFAULT_POSITION, preset = presets[2] as typeof defaultSetup.preset) {
  store().begin({ ...defaultSetup, mode, side, preset }, new Chess(fen))
}
/** Plays coordinate moves for whoever is to move. */
function line(...moves: string[]) {
  for (const move of moves) {
    const { setup, game, human } = store()
    expect(store().play(at(move), setup.mode === 'bot' && game.turn() !== human ? 'bot' : 'human')).toBe(true)
  }
}
const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8']

beforeEach(() => {
  setSystemTime()
  usePreferences.setState(defaultPreferences)
  begin('bot')
})

describe('premove queue', () => {
  test('plays one queued move after each bot reply', () => {
    line('e2e4')
    expect(store().enqueuePremove(at('g1f3'))).toBe(true)
    expect(store().enqueuePremove(at('f3g5'))).toBe(true)
    expect(store().premove).toEqual(store().premoves[0])
    line('e7e5')
    expect(sans()).toEqual(['e4', 'e5', 'Nf3'])
    expect(store().premoves).toEqual([at('f3g5')])
    expect(store().premove).toEqual(at('f3g5'))
    line('b8c6')
    expect(sans()).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Ng5'])
    expect(store().premove).toBeNull()
  })
  test('drops the whole queue when one move becomes illegal', () => {
    line('e2e4')
    store().enqueuePremove(at('e4e5'))
    store().enqueuePremove(at('e5e6'))
    line('e7e5')
    expect(sans()).toEqual(['e4', 'e5'])
    expect(store().premoves).toEqual([])
    expect(store().game.turn()).toBe('w')
  })
  test('accepts only own pieces, on the bot’s turn, up to the limit', () => {
    expect(store().enqueuePremove(at('e2e4'))).toBe(false)
    line('e2e4')
    expect(store().enqueuePremove(at('e7e5'))).toBe(false)
    expect(store().enqueuePremove(at('e2e4'))).toBe(false)
    for (let index = 0; index < premoveLimit; index++) expect(store().enqueuePremove(at(index % 2 ? 'f3g1' : 'g1f3'))).toBe(true)
    expect(store().enqueuePremove(at('g1f3'))).toBe(false)
    store().clearPremoves()
    expect(store().premoves).toEqual([])
  })
  test('queue replaces the chain, clears it with null, and respects the preference', () => {
    line('e2e4')
    store().enqueuePremove(at('g1f3'))
    store().queue(at('d2d4'))
    expect(store().premoves).toEqual([at('d2d4')])
    store().queue(null)
    expect(store().premove).toBeNull()
    usePreferences.getState().update({ premoveEnabled: false })
    store().queue(at('d2d4'))
    expect(store().enqueuePremove(at('d2d4'))).toBe(false)
    expect(store().premoves).toEqual([])
  })
  test('tracks castled rooks through a chain', () => {
    const game = new Chess('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1')
    expect(pieceAfter(game, [at('e1g1')], 'f1')?.type).toBe('r')
    expect(pieceAfter(game, [at('e1g1')], 'h1')).toBeUndefined()
    expect(pieceAfter(game, [at('e1c1'), at('d1d5')], 'd5')?.type).toBe('r')
  })
  test('promotes a premoved pawn to a queen when no piece was chosen', () => {
    begin('bot', 'w', '7k/P7/8/8/8/8/8/4K3 b - - 0 1')
    store().enqueuePremove({ from: 'a7', to: 'a8' })
    line('h8h7')
    expect(sans()).toEqual(['Kh7', 'a8=Q'])
  })
  test('auto-queen applies to a normal move only when enabled', () => {
    begin('local', 'w', '7k/P7/8/8/8/8/8/4K3 w - - 0 1')
    expect(store().play({ from: 'a7', to: 'a8' })).toBe(false)
    usePreferences.getState().update({ autoQueen: true })
    expect(store().play({ from: 'a7', to: 'a8' })).toBe(true)
    expect(sans()).toEqual(['a8=Q+'])
  })
})

describe('takeback', () => {
  test('returns to the player’s last turn whether or not the bot has replied', () => {
    line('e2e4', 'e7e5', 'g1f3', 'b8c6')
    expect(store().takeback()).toBe(true)
    expect(sans()).toEqual(['e4', 'e5'])
    line('g1f3')
    expect(store().takeback()).toBe(true)
    expect(sans()).toEqual(['e4', 'e5'])
    expect(store().takeback()).toBe(true)
    expect(store().takeback()).toBe(false)
    expect(store()).toMatchObject({ history: [], cursor: 0 })
    expect(store().game.fen()).toBe(DEFAULT_POSITION)
  })
  test('keeps the bot’s opening move when the player has Black', () => {
    begin('bot', 'b')
    line('e2e4')
    expect(store().takeback()).toBe(false)
    line('e7e5', 'g1f3')
    expect(store().takeback()).toBe(true)
    expect(sans()).toEqual(['e4'])
  })
  test('restores both clocks and restarts from now', () => {
    setSystemTime(new Date(1_000_000))
    line('e2e4')
    setSystemTime(new Date(1_010_000))
    line('e7e5')
    const before = store().clock.remaining
    setSystemTime(new Date(1_040_000))
    line('g1f3')
    setSystemTime(new Date(1_045_000))
    line('b8c6')
    expect(store().takeback()).toBe(true)
    expect(store().clock).toMatchObject({ remaining: before, since: 1_045_000 })
    expect(store().clockHistory).toHaveLength(3)
    store().takeback()
    expect(store().clock).toMatchObject({ remaining: { w: 180000, b: 180000 }, since: null })
  })
  test('refuses once the game is over or the flag has fallen', () => {
    line('e2e4', 'e7e5')
    setSystemTime(new Date(Date.now() + 400_000))
    expect(store().takeback()).toBe(false)
    expect(store().result?.title).toBe('Timeout')
    expect(takebackPly(store())).toBeNull()
  })
  test('undoes one ply in analysis, including a finished game', () => {
    begin('analysis')
    line('f2f3', 'e7e5', 'g2g4', 'd8h4')
    expect(store().result?.title).toBe('Checkmate')
    expect(store().takeback()).toBe(true)
    expect(store().result).toBeNull()
    expect(sans()).toEqual(['f3', 'e5', 'g4'])
    store().seek(1)
    expect(store().takeback()).toBe(false)
  })
})

describe('draws', () => {
  test('pass-and-play offers can be accepted, declined, or answered with a move', () => {
    begin('local')
    line('e2e4')
    expect(store().offerDraw()).toBe(false)
    line('e7e5')
    expect(store().acceptDraw()).toBe(false)
    expect(store().offerDraw()).toBe(true)
    expect(store().drawOffer).toEqual({ by: 'w', ply: 2, status: 'pending' })
    line('g1f3')
    expect(store().drawOffer?.status).toBe('pending')
    line('b8c6')
    expect(store().drawOffer).toBeNull()
    store().offerDraw()
    expect(store().declineDraw()).toBe(true)
    expect(canOfferDraw(store())).toBe(false)
    line('f1c4', 'f8c5', 'd2d3', 'd7d6', 'c2c3', 'a7a6')
    expect(store().offerDraw()).toBe(true)
    expect(store().acceptDraw()).toBe(true)
    expect(store().result).toEqual({ title: 'Draw by agreement' })
    expect(store().clock.since).toBeNull()
  })
  test('a bot declines an early offer and accepts when it is losing', () => {
    line('e2e4', 'e7e5')
    expect(store().offerDraw()).toBe(true)
    expect(store()).toMatchObject({ result: null, drawOffer: { status: 'declined' } })
    begin('bot', 'w', '4k3/8/8/8/8/8/8/QQ2K3 w - - 0 1')
    line('a1a2', 'e8e7')
    store().offerDraw()
    expect(store().result?.title).toBe('Draw by agreement')
  })
  test('threefold repetition waits for a claim', () => {
    begin('local')
    line(...shuffle)
    expect(store().claimDraw()).toBe(false)
    line(...shuffle)
    expect(store().result).toBeNull()
    expect(drawClaim(store())?.title).toBe('Threefold repetition')
    expect(store().claimDraw()).toBe(true)
    expect(store().result).toEqual({ title: 'Threefold repetition' })
  })
  test('the player can claim fifty moves, and a bot to move claims at once', () => {
    const fen = '4k3/8/8/8/8/8/8/R3K3 w - - 98 80'
    begin('bot', 'w', fen)
    line('a1a2', 'e8e7')
    expect(store().result).toBeNull()
    expect(store().claimDraw()).toBe(true)
    expect(store().result?.title).toBe('50-move rule')
    begin('bot', 'w', fen.replace('98', '99'))
    line('a1a2')
    expect(store().result?.title).toBe('50-move rule')
  })
  test('five repetitions end the game', () => {
    begin('local')
    line(...shuffle, ...shuffle, ...shuffle, ...shuffle)
    expect(store().result?.title).toBe('Fivefold repetition')
  })
})

describe('analysis variations', () => {
  const mainline = ['e4', 'e5', 'Nf3', 'Nc6']
  beforeEach(() => {
    begin('analysis')
    line('e2e4', 'e7e5', 'g1f3', 'b8c6')
  })
  test('keeps the mainline when a different move is played earlier', () => {
    store().seek(1)
    line('c7c5', 'g1f3')
    expect(sans()).toEqual(['e4', 'c5', 'Nf3'])
    expect(store().variations[1]).toMatchObject([{ id: 0, parent: 1, main: true }])
    expect(store().variations[1][0].moves.map(move => move.san)).toEqual(['e5', 'Nf3', 'Nc6'])
    expect(store().returnToMainline()).toBe(true)
    expect(sans()).toEqual(mainline)
    expect(store().cursor).toBe(1)
    const [branch] = store().variations[1]
    expect(store().loadVariation(branch.id)).toBe(true)
    expect(sans()).toEqual(['e4', 'c5', 'Nf3'])
    expect(store().cursor).toBe(2)
  })
  test('replaying a known move steps along its line without a duplicate', () => {
    store().seek(1)
    line('e7e5')
    expect(store()).toMatchObject({ cursor: 2, activeLine: 0, variations: {} })
    expect(sans()).toEqual(mainline)
    store().seek(1)
    line('c7c5')
    store().returnToMainline()
    line('c7c5')
    expect(store().lines).toHaveLength(2)
    expect(sans()).toEqual(['e4', 'c5'])
  })
  test('supports a branch inside a branch', () => {
    store().seek(1)
    line('c7c5', 'g1f3', 'd7d6')
    store().seek(2)
    line('b1c3')
    expect(sans()).toEqual(['e4', 'c5', 'Nc3'])
    expect(Object.keys(store().variations)).toEqual(['1', '2'])
    store().returnToMainline()
    expect(store().variations[1]).toHaveLength(2)
  })
  test('undoing the only move of a side line returns to its parent', () => {
    store().seek(1)
    line('c7c5')
    expect(store().takeback()).toBe(true)
    expect(store()).toMatchObject({ activeLine: 0, cursor: 1, variations: {} })
    expect(sans()).toEqual(mainline)
  })
  test('keeps variations when the same line is reopened, and drops them for another game', () => {
    store().seek(1)
    line('c7c5')
    const { setup, start, history } = store()
    store().begin(setup, gameAt(start, history, history.length))
    expect(store().variations[1]).toHaveLength(1)
    begin('analysis')
    expect(store()).toMatchObject({ variations: {}, activeLine: 0 })
    expect(store().returnToMainline()).toBe(false)
  })
  test('counts played moves but not navigation', () => {
    const { played } = store()
    store().seek(1)
    expect(store().played).toBe(played)
    line('c7c5')
    expect(store().played?.count).toBe(played!.count + 1)
    store().returnToMainline()
    expect(store().played?.move.san).toBe('c5')
  })
})

describe('annotations and preferences', () => {
  const red = { from: 'e2', to: 'e4', color: '#d04f47' } as const
  test('toggles, recolors, and undoes marks without duplicates', () => {
    const marks = () => useAnnotations.getState().marks
    const { toggle, add, undo, clear, reset } = useAnnotations.getState()
    toggle(red)
    add({ ...red, color: '#D04F47' })
    expect(marks()).toEqual([red])
    toggle({ ...red, color: '#4b994b' })
    expect(marks()).toEqual([{ ...red, color: '#4b994b' }])
    undo()
    expect(marks()).toEqual([red])
    toggle(red)
    expect(marks()).toEqual([])
    undo()
    clear()
    undo()
    expect(marks()).toEqual([red])
    reset()
    undo()
    expect(marks()).toEqual([])
  })
  test('upgrades old settings and repairs damaged ones', () => {
    expect(restorePreferences({ theme: 'walnut', pieces: 'flat', sound: false, coordinates: true, evaluation: false }))
      .toEqual({ ...defaultPreferences, theme: 'walnut', pieces: 'flat', sound: false, evaluation: false })
    expect(restorePreferences({ theme: 'missing', soundPack: 'silent', animationSpeed: 3, autoQueen: 'yes' })).toEqual(defaultPreferences)
    expect(restorePreferences(null)).toEqual(defaultPreferences)
  })
})
