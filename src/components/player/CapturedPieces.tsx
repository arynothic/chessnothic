import type { Color, Move } from 'chess.js'
import { Piece } from '@/components/pieces/Piece'
import { opposite, values } from '@/utils/chess'

export function CapturedPieces({ color, history }: { color: Color; history: Move[] }) {
  const captured = history.filter(move => move.color === color && move.captured).flatMap(move => move.captured ? [move.captured] : []).sort((a, b) => values[a] - values[b])
  const balance = Math.round(history.reduce((sum, move) => sum
    + (move.color === color ? 1 : -1) * ((move.captured ? values[move.captured] : 0) + (move.promotion ? values[move.promotion] - 100 : 0)), 0) / 100)
  if (!captured.length && balance <= 0) return null
  return <span className="captured-pieces" aria-label={`${captured.length} captured pieces`}>
    {captured.map((type, index) => <Piece key={`${type}${index}`} color={opposite(color)} type={type} mini />)}
    {balance > 0 && <span className="material">+{balance}</span>}
  </span>
}
