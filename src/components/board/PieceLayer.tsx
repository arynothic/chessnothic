'use client'
import { useLayoutEffect, useRef } from 'react'
import type { Chess, Color, Move, Square } from 'chess.js'
import { Piece, type PieceTheme } from '@/components/pieces/Piece'
import { positionOf } from '@/utils/chess'

export function PieceLayer({ game, history, cursor, orientation, theme, hidden, skipAnimation }: {
  game: Chess; history: Move[]; cursor: number; orientation: Color; theme: PieceTheme
  hidden?: Square; skipAnimation: string | null
}) {
  const layer = useRef<HTMLDivElement>(null)
  const previous = useRef({ cursor, orientation, history })
  useLayoutEffect(() => {
    const old = previous.current
    previous.current = { cursor, orientation, history }
    if (old.orientation !== orientation || Math.abs(old.cursor - cursor) !== 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const backward = old.cursor > cursor
    const move = (backward ? old.history : history)[Math.max(cursor, old.cursor) - 1]
    if (!move) return
    if (old.history !== history && skipAnimation === move.after && !backward) return
    const slide = (from: Square, to: Square) => {
      const start = positionOf(backward ? to : from, orientation)
      const end = positionOf(backward ? from : to, orientation)
      layer.current?.querySelector(`[data-piece="${backward ? from : to}"]`)?.animate(
        [{ transform: `translate(${(start.x - end.x) * 100}%, ${(start.y - end.y) * 100}%)` }, { transform: 'translate(0,0)' }],
        { duration: 135, easing: 'cubic-bezier(.2,.65,.35,1)' },
      )
    }
    slide(move.from, move.to)
    if (move.isKingsideCastle() || move.isQueensideCastle()) {
      const kingside = move.isKingsideCastle()
      slide(`${kingside ? 'h' : 'a'}${move.from[1]}` as Square, `${kingside ? 'f' : 'd'}${move.from[1]}` as Square)
    }
  }, [cursor, history, orientation, skipAnimation])
  return <div ref={layer} className="piece-layer" aria-hidden="true">
    {game.board().flat().map(piece => {
      if (!piece || piece.square === hidden) return null
      const { x, y } = positionOf(piece.square, orientation)
      return <span key={piece.square} data-piece={piece.square} className="board-piece" style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }}>
        <Piece type={piece.type} color={piece.color} theme={theme} />
      </span>
    })}
  </div>
}
