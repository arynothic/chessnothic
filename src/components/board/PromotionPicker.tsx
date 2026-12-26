'use client'
import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react'
import type { Color, Square } from 'chess.js'
import { Piece, type PieceTheme } from '@/components/pieces/Piece'
import { pieceNames, positionOf } from '@/utils/chess'
import { reducedMotion } from './PieceLayer'

export type Promotion = 'q' | 'r' | 'b' | 'n'
const options: Promotion[] = ['q', 'r', 'b', 'n']
export function PromotionPicker({ target, color, orientation, theme, choose, cancel }: {
  target: Square; color: Color; orientation: Color; theme: PieceTheme
  choose: (piece: Promotion) => void; cancel: () => void
}) {
  const backdrop = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = backdrop.current
    const board = node?.parentElement
    node?.querySelector('button')?.focus({ preventScroll: true })
    return () => {
      if (!node || !board) return
      const held = node.contains(document.activeElement)
      // The move is already played, so an inert copy fades out without holding it up.
      queueMicrotask(() => {
        if (node.isConnected) return
        if (held) board.querySelector<HTMLElement>(`[data-square="${target}"]`)?.focus({ preventScroll: true })
        const ghost = node.cloneNode(true) as HTMLElement
        ghost.inert = true
        ghost.classList.add('leaving')
        board.append(ghost)
        ghost.animate(reducedMotion() ? { opacity: [1, 0] } : { opacity: [1, 0], scale: ['1', '.99'] }, { duration: 130, easing: 'ease-out' })
          .finished.catch(() => undefined).finally(() => ghost.remove())
      })
    }
  }, [target])
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel(); return }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const buttons = [...event.currentTarget.querySelectorAll('button')]
    const index = buttons.findIndex(button => button === document.activeElement)
    buttons[(index + (y === 7 ? -step : step) + buttons.length) % buttons.length].focus()
  }
  const { x, y } = positionOf(target, orientation)
  return <div ref={backdrop} className="promotion-backdrop" onPointerDown={event => { event.stopPropagation(); if (event.target === event.currentTarget) cancel() }}
    onKeyDown={navigate}>
    <div className={`promotion-picker ${y === 7 ? 'reverse' : ''}`} role="group" aria-label="Promote pawn" style={{ left: `${x * 12.5}%`, ...(y === 7 ? { bottom: 0 } : { top: 0 }) }}>
      {options.map((type, i) => <button key={type} style={{ '--i': i } as CSSProperties} aria-label={`Promote to ${pieceNames[type]}`} onClick={() => choose(type)}><span><Piece type={type} color={color} theme={theme} /></span></button>)}
    </div>
  </div>
}
