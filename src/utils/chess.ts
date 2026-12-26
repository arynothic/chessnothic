import { Chess, DEFAULT_POSITION, type Color, type Move, type Piece, type Square } from 'chess.js'

export const opposite = (color: Color): Color => color === 'w' ? 'b' : 'w'
export const pieceNames = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const values = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
export const squareAt = (index: number, orientation: Color): Square => {
  const logical = orientation === 'w' ? index : 63 - index
  return `${'abcdefgh'[logical % 8]}${8 - Math.floor(logical / 8)}` as Square
}
export const positionOf = (square: Square, orientation: Color) => {
  const logical = 'abcdefgh'.indexOf(square[0]) + (8 - Number(square[1])) * 8
  const index = orientation === 'w' ? logical : 63 - logical
  return { x: index % 8, y: Math.floor(index / 8) }
}
/** Drops castling rights that the king and rook placement cannot support. */
function castlingRights(game: Chess, rights: string) {
  const homes = [['K', 'e1', 'h1', 'w'], ['Q', 'e1', 'a1', 'w'], ['k', 'e8', 'h8', 'b'], ['q', 'e8', 'a8', 'b']] as const
  return homes.filter(([flag, king, rook, color]) => rights.includes(flag)
    && game.get(king)?.type === 'k' && game.get(king)?.color === color
    && game.get(rook)?.type === 'r' && game.get(rook)?.color === color).map(([flag]) => flag).join('') || '-'
}
function loadFen(game: Chess, fen: string) {
  game.load(fen)
  const waiting = opposite(game.turn())
  const king = game.board().flat().find(piece => piece?.type === 'k' && piece.color === waiting)
  if (king && game.isAttacked(king.square, game.turn())) throw new Error('Invalid FEN: the side to move could capture the king.')
  const fields = game.fen().split(' ')
  const rights = castlingRights(game, fields[2])
  if (rights !== fields[2]) game.load([fields[0], fields[1], rights, ...fields.slice(3)].join(' '))
}
export function readGame(input: string, format: 'FEN' | 'PGN') {
  const game = new Chess()
  const data = input.trim()
  if (!data) throw new Error(`Enter a ${format} to load.`)
  if (format === 'FEN') loadFen(game, data)
  else {
    game.loadPgn(data, { strict: false })
    if (!game.history().length && !Object.keys(game.getHeaders()).some(key => ['Event', 'White', 'Black', 'FEN'].includes(key) && game.getHeaders()[key] !== '?') && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(data)) {
      throw new Error('No valid moves or game headers were found.')
    }
  }
  return game
}
export const initialFen = (game: Chess, moves: Move[]) => moves[0]?.before ?? game.fen()
export function gameAt(start: string, history: Move[], ply: number) {
  const game = new Chess(start)
  for (const move of history.slice(0, ply)) game.move(move)
  return game
}
export interface Result { title: string; winner?: Color }
export function resultOf(game: Chess): Result | null {
  if (game.isCheckmate()) return { title: 'Checkmate', winner: opposite(game.turn()) }
  if (game.isStalemate()) return { title: 'Stalemate' }
  if (game.isThreefoldRepetition()) return { title: 'Threefold repetition' }
  if (game.isInsufficientMaterial()) return { title: 'Insufficient material' }
  if (game.isDrawByFiftyMoves()) return { title: '50-move rule' }
  return null
}
const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
/** Counts how often the last position of a line has occurred. */
export function repetitions(start: string, history: Pick<Move, 'after'>[]) {
  const keys = [start, ...history.map(move => move.after)].map(positionKey)
  return keys.filter(key => key === keys[keys.length - 1]).length
}
/** A draw that the player to move may claim without ending the game automatically. */
export function claimableDraw(game: Chess): Result | null {
  if (game.isCheckmate() || game.isStalemate()) return null
  if (game.isThreefoldRepetition()) return { title: 'Threefold repetition' }
  if (game.isDrawByFiftyMoves()) return { title: '50-move rule' }
  return null
}
/**
 * The result that ends a game in progress. Threefold repetition and the 50-move rule wait for a claim,
 * while fivefold repetition and 75 moves end the game outright.
 */
export function liveResult(game: Chess, start: string, history: Pick<Move, 'after'>[]): Result | null {
  if (game.isCheckmate()) return { title: 'Checkmate', winner: opposite(game.turn()) }
  if (game.isStalemate()) return { title: 'Stalemate' }
  if (game.isInsufficientMaterial()) return { title: 'Insufficient material' }
  if (game.isThreefoldRepetition() && repetitions(start, history) >= 5) return { title: 'Fivefold repetition' }
  if (Number(game.fen().split(' ')[4]) >= 150) return { title: '75-move rule' }
  return null
}
/** Whether any legal sequence could let this color deliver mate, judged by material alone. */
export function hasMatingMaterial(game: Chess, color: Color) {
  const pieces = game.board().flat().filter(piece => piece !== null)
  const own = pieces.filter(piece => piece.color === color && piece.type !== 'k')
  const other = pieces.filter(piece => piece.color !== color && piece.type !== 'k')
  if (!own.length) return false
  if (own.some(piece => piece.type === 'p' || piece.type === 'r' || piece.type === 'q')) return true
  // A lone knight needs an enemy piece other than a queen to block its own king's escape.
  if (own.some(piece => piece.type === 'n')) return own.length > 1 || other.some(piece => piece.type !== 'q')
  // Bishops of one square color need a pawn, a knight, or a bishop of the other color to help.
  const shades = new Set(pieces.filter(piece => piece.type === 'b')
    .map(({ square }) => ('abcdefgh'.indexOf(square[0]) + Number(square[1])) % 2))
  return shades.size > 1 || other.some(piece => piece.type === 'p' || piece.type === 'n')
}
export function timeoutResult(game: Chess, flagged: Color): Result {
  const winner = opposite(flagged)
  return hasMatingMaterial(game, winner) ? { title: 'Timeout', winner } : { title: 'Timeout · insufficient mating material' }
}

/** The piece on a square once every queued premove has been carried out. */
export function pieceAfter(game: Chess, moves: { from: Square; to: Square }[], square: Square): Piece | undefined {
  if (!moves.length) return game.get(square)
  const earlier = moves.slice(0, -1)
  const { from, to } = moves[moves.length - 1]
  if (square === to) return pieceAfter(game, earlier, from)
  if (square === from) return undefined
  if (from[0] === 'e' && (to[0] === 'g' || to[0] === 'c') && from[1] === to[1] && from[1] === square[1]
    && pieceAfter(game, earlier, from)?.type === 'k') {
    const [rook, landing] = to[0] === 'g' ? ['h', 'f'] : ['a', 'd']
    if (square[0] === landing) return pieceAfter(game, earlier, `${rook}${square[1]}` as Square)
    if (square[0] === rook) return undefined
  }
  return pieceAfter(game, earlier, square)
}

export type Phase = 'Opening' | 'Middlegame' | 'Endgame'
const phases: Phase[] = ['Opening', 'Middlegame', 'Endgame']
export function phaseOf(fen: string): Phase {
  const [board, , , , , move] = fen.split(' ')
  const weights: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 }
  const material = [...board.toLowerCase()].reduce((sum, piece) => sum + (weights[piece] ?? 0), 0)
  if (material <= 26) return 'Endgame'
  return Number(move) > 10 || material <= 46 ? 'Middlegame' : 'Opening'
}
/** The phase at every ply, starting with the initial position. A game never returns to an earlier phase. */
export function gamePhases(start: string, history: Pick<Move, 'after'>[]) {
  let reached = 0
  return [start, ...history.map(move => move.after)].map(fen => {
    reached = Math.max(reached, phases.indexOf(phaseOf(fen)))
    return phases[reached]
  })
}

const openings: [string, string, string][] = [
  ['e4', 'B00', "King’s Pawn Opening"], ['d4', 'A40', "Queen’s Pawn Opening"],
  ['Nf3', 'A04', 'Réti Opening'], ['c4', 'A10', 'English Opening'],
  ['e4 e5', 'C20', 'Open Game'], ['e4 e5 Nf3 Nc6 Bb5', 'C60', 'Ruy Lopez'],
  ['e4 e5 Nf3 Nc6 Bc4', 'C50', 'Italian Game'], ['e4 e5 Nf3 Nc6 d4', 'C44', 'Scotch Game'],
  ['e4 e5 Nf3 Nf6', 'C42', 'Petrov’s Defense'], ['e4 c5', 'B20', 'Sicilian Defense'],
  ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'B90', 'Sicilian Defense · Najdorf'],
  ['e4 e6', 'C00', 'French Defense'], ['e4 c6', 'B10', 'Caro-Kann Defense'],
  ['e4 d5', 'B01', 'Scandinavian Defense'], ['d4 d5 c4', 'D06', 'Queen’s Gambit'],
  ['d4 d5 c4 e6', 'D30', 'Queen’s Gambit Declined'], ['d4 d5 c4 dxc4', 'D20', 'Queen’s Gambit Accepted'],
  ['d4 Nf6 c4 g6', 'E60', 'King’s Indian Defense'], ['d4 Nf6 c4 e6 Nc3 Bb4', 'E20', 'Nimzo-Indian Defense'],
  ['d4 d5 Bf4', 'D00', 'London System'],
]
export function detectOpening(start: string, moves: Move[], cursor: number) {
  if (start !== DEFAULT_POSITION) return null
  const line = moves.slice(0, cursor).map(move => move.san).join(' ')
  return openings.filter(([prefix]) => line === prefix || line.startsWith(prefix + ' '))
    .sort(([a], [b]) => b.length - a.length)[0] ?? null
}
