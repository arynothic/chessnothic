import type { Color, Move, PieceSymbol } from 'chess.js'
import { Piece } from '@/components/pieces/Piece'
import { opposite, pieceNames, values } from '@/utils/chess'

const order: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q']
export function CapturedPieces({ color, history }: { color: Color; history: Move[] }) {
  const captured = history.flatMap(move => move.color === color && move.captured ? [move.captured] : [])
  const groups = order.map(type => ({ type, count: captured.filter(piece => piece === type).length })).filter(group => group.count)
  const balance = Math.round(history.reduce((sum, move) => sum
    + (move.color === color ? 1 : -1) * ((move.captured ? values[move.captured] : 0) + (move.promotion ? values[move.promotion] - 100 : 0)), 0) / 100)
  if (!captured.length && balance <= 0) return null
  const label = [
    groups.length && `Captured ${groups.map(({ type, count }) => `${count} ${pieceNames[type]}${count > 1 ? 's' : ''}`).join(', ')}`,
    balance > 0 && `ahead by ${balance}`,
  ].filter(Boolean).join(', ')
  return <span className="captured-pieces" role="img" aria-label={label}>
    {groups.map(({ type, count }) => <span key={type} className="captured-group">
      {Array.from({ length: count }, (_, index) => <Piece key={index} color={opposite(color)} type={type} mini />)}
    </span>)}
    {balance > 0 && <span className="material">+{balance}</span>}
  </span>
}
