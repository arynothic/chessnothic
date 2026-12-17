import { Chess, DEFAULT_POSITION, type Color, type Move, type Square } from 'chess.js'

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
export function readGame(input: string, format: 'FEN' | 'PGN') {
  const game = new Chess()
  const data = input.trim()
  if (!data) throw new Error(`Enter a ${format} to load.`)
  if (format === 'FEN') game.load(data)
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
export function timeoutResult(game: Chess, flagged: Color): Result {
  const winner = opposite(flagged)
  const pieces = game.board().flat().filter(piece => piece?.color === winner && piece.type !== 'k')
  const bareOpponent = game.board().flat().every(piece => piece?.color !== flagged || piece.type === 'k')
  if (!pieces.length || (bareOpponent && pieces.length === 1 && pieces.some(piece => piece?.type === 'b' || piece?.type === 'n'))) {
    return { title: 'Timeout · insufficient mating material' }
  }
  return { title: 'Timeout', winner }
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
