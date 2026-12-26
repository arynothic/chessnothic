'use client'
import type { Color } from 'chess.js'
import { useAnnotations, type Annotation } from '@/store/annotations'
import { positionOf } from '@/utils/chess'

export function arrowPath(mark: Annotation, orientation: Color) {
  const a = positionOf(mark.from, orientation)
  const b = positionOf(mark.to, orientation)
  const x = a.x + .5
  const y = a.y + .5
  const dx = b.x - a.x
  const dy = b.y - a.y
  const knight = Math.abs(dx * dy) === 2
  const vx = knight ? (Math.abs(dx) === 1 ? dx : 0) : dx / Math.hypot(dx, dy)
  const vy = knight ? (Math.abs(dy) === 1 ? dy : 0) : dy / Math.hypot(dx, dy)
  const tipX = x + dx - vx * .13
  const tipY = y + dy - vy * .13
  const neckX = tipX - vx * .26
  const neckY = tipY - vy * .26
  const shoulder = .2
  return {
    shaft: `M ${x} ${y} ${knight ? `L ${x + dx - vx} ${y + dy - vy} ` : ''}L ${neckX} ${neckY}`,
    head: `M ${tipX} ${tipY} L ${neckX - vy * shoulder} ${neckY + vx * shoulder} L ${neckX + vy * shoulder} ${neckY - vx * shoulder} Z`,
  }
}

export function AnnotationOverlay({ orientation }: { orientation: Color }) {
  const { marks, draft } = useAnnotations()
  return <svg className="annotation-overlay" viewBox="0 0 8 8" aria-hidden="true">
    {[...marks, ...(draft && draft.from !== draft.to ? [draft] : [])].map(mark => {
      const preview = mark === draft
      const key = preview ? `draft-${mark.from}` : `${mark.from}${mark.to}${mark.color}`
      if (mark.from === mark.to) {
        const { x, y } = positionOf(mark.from, orientation)
        return <g key={key} className="annotation"><rect x={x} y={y} width="1" height="1" fill={mark.color} opacity=".63" /></g>
      }
      const path = arrowPath(mark, orientation)
      return <g key={key} className="annotation"><g opacity={preview ? .56 : .82}>
        <path d={path.shaft} fill="none" stroke={mark.color} strokeWidth=".15" strokeLinecap="round" strokeLinejoin="round" />
        <path d={path.head} fill={mark.color} stroke={mark.color} strokeWidth=".035" strokeLinejoin="round" />
      </g></g>
    })}
  </svg>
}
