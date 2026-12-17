'use client'
import type { Color } from 'chess.js'
import { evaluationLabel, MATE } from '@/engine/search'

export function EvalBar({ score, orientation }: { score: number; orientation: Color }) {
  const white = Math.abs(score) > MATE - 100 ? score > 0 ? 96 : 4 : 50 + 44 * Math.tanh(score / 430)
  const bottom = orientation === 'w' ? white : 100 - white
  return <div className={`eval-bar ${orientation === 'b' ? 'inverted' : ''}`} title={`White evaluation ${evaluationLabel(score)}`} role="img" aria-label={`White evaluation ${evaluationLabel(score)}`}>
    <div className="eval-fill" style={{ height: `${bottom}%` }} />
    <span className={`eval-label ${bottom < 50 ? 'at-top' : ''}`}>{evaluationLabel(score)}</span>
  </div>
}
