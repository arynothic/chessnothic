'use client'
import type { CSSProperties } from 'react'
import type { Color } from 'chess.js'
import { evaluationLabel, MATE } from '@/engine/search'

/* Vertical beside the board on wide screens, horizontal above it on phones. The fill is
   the near player's share; CSS turns --share into a composited scale on either axis. */
export function EvalBar({ score, orientation, depth }: { score: number; orientation: Color; depth?: number }) {
  const mate = Math.abs(score) > MATE - 100
  const white = mate ? score > 0 ? 1 : 0 : .5 + .44 * Math.tanh(score / 430)
  const share = orientation === 'w' ? white : 1 - white
  const label = evaluationLabel(score)
  const near = share >= .5
  const title = `White evaluation ${label}${depth ? ` (depth ${depth})` : ''}`
  return <div key={orientation} className={`eval-bar ${orientation === 'b' ? 'inverted' : ''} ${mate ? 'eval-mate' : ''}`}
    style={{ '--share': share } as CSSProperties} title={title} role="img" aria-label={`White evaluation ${label}`}>
    <span className="eval-fill" />
    <span className="eval-ticks" />
    <span className="eval-center" />
    <span className="eval-label far" data-shown={!near}>{label}</span>
    <span className="eval-label near" data-shown={near}>{label}</span>
  </div>
}
