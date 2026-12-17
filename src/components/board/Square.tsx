'use client'
import type { ReactNode } from 'react'

export function Square({ label, light, classes, rank, file, hint, onPress }: {
  label: string; light: boolean; classes: string; rank?: string; file?: string
  hint?: 'move' | 'capture'; onPress: () => void; children?: ReactNode
}) {
  return <button type="button" className={`board-square ${light ? 'light' : 'dark'} ${classes}`} aria-label={label}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPress() }
    }}>
    {rank && <span aria-hidden="true" className="rank-label">{rank}</span>}
    {file && <span aria-hidden="true" className="file-label">{file}</span>}
    {hint && <span aria-hidden="true" className={`hint-${hint}`} />}
  </button>
}
