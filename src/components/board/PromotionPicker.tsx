'use client'
import { useEffect, useRef } from 'react'
import type { Color, Square } from 'chess.js'
import { Piece, type PieceTheme } from '@/components/pieces/Piece'
import { pieceNames, positionOf } from '@/utils/chess'

export type Promotion = 'q' | 'r' | 'b' | 'n'
const options: Promotion[] = ['q', 'r', 'b', 'n']
export function PromotionPicker({ target, color, orientation, theme, choose, cancel }: {
  target: Square; color: Color; orientation: Color; theme: PieceTheme
  choose: (piece: Promotion) => void; cancel: () => void
}) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus() }, [])
  const { x, y } = positionOf(target, orientation)
  return <div className="promotion-backdrop" onPointerDown={event => { event.stopPropagation(); if (event.target === event.currentTarget) cancel() }}
    onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); cancel() } }}>
    <div className={`promotion-picker ${y === 7 ? 'reverse' : ''}`} role="group" aria-label="Promote pawn" style={{ left: `${x * 12.5}%`, ...(y === 7 ? { bottom: 0 } : { top: 0 }) }}>
      {options.map((type, i) => <button ref={i === 0 ? first : undefined} key={type} aria-label={`Promote to ${pieceNames[type]}`} onClick={() => choose(type)}><Piece type={type} color={color} theme={theme} /></button>)}
    </div>
  </div>
}
