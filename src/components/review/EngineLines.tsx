'use client'
import { useState } from 'react'
import { Chess, type Square } from 'chess.js'
import { X } from 'lucide-react'
import { PuzzleBoard } from '@/components/puzzles/PuzzleBoard'
import { scoreLabel, toSan, type EngineLine } from './review'
import { useQuickLook } from './useQuickLook'
import styles from './ReviewPanel.module.css'

export interface LinePreview { fen: string; moves: string[] }
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

export function EngineLines({ fen, lines, depth, nps, thinking = false, limit = 3, orientation = 'w', onPreview }: {
  fen: string
  /** MultiPV lines, best first. Rough local candidates are shown until these arrive. */
  lines?: readonly EngineLine[]
  depth?: number
  nps?: number
  thinking?: boolean
  limit?: number
  orientation?: 'w' | 'b'
  /** Called with the moves up to the one selected. The inline preview is shown either way. */
  onPreview?: (preview: LinePreview) => void
}) {
  const local = !lines?.length
  const quick = useQuickLook([fen], { count: limit, enabled: local })
  const shown = (local ? quick.looks[0]?.lines ?? [] : lines).slice(0, limit)
  const [selected, setSelected] = useState<{ fen: string; line: number; ply: number } | null>(null)
  const active = selected?.fen === fen ? selected : null
  const [, turn, , , , move] = fen.split(' ')
  const offset = turn === 'b' ? 1 : 0
  const reached = depth ?? Math.max(0, ...shown.map(line => line.depth ?? 0))
  const sans = shown.map(line => toSan(fen, line.moves))
  const previewMoves = active ? sans[active.line]?.slice(0, active.ply + 1) ?? [] : []
  const preview = previewMoves.length ? replay(fen, previewMoves) : null
  const status = local ? 'Quick estimate' : [reached > 0 && `Depth ${reached}`, nps && `${compact.format(nps)} nodes/s`].filter(Boolean).join(' · ')

  return <section className={styles.lines} aria-label="Engine lines" aria-busy={thinking || undefined}>
    <header><h3>Engine lines</h3><span>{status}{thinking && <i className={styles.pulse} role="img" aria-label="Thinking" />}</span></header>
    {!shown.length && <p className={styles.quiet}>{quick.failed ? 'Engine lines are unavailable.' : quick.complete ? 'The game is over in this position.' : 'Looking for candidate moves…'}</p>}
    <ol>
      {shown.map((line, index) => <li key={`${index}:${line.moves[0]}`}>
        <span className={styles.score} data-side={(line.mate ?? line.score) >= 0 ? 'white' : 'black'}>{scoreLabel(line.score, line.mate)}</span>
        <div className={styles.continuation}>
          {sans[index].map((san, ply) => {
            const number = Number(move || 1) + Math.floor((ply + offset) / 2)
            const white = (ply + offset) % 2 === 0
            return <button type="button" key={ply} aria-pressed={active?.line === index && active.ply === ply}
              aria-label={`Preview ${number}${white ? '.' : '…'} ${san}`}
              onClick={() => { setSelected({ fen, line: index, ply }); onPreview?.({ fen, moves: sans[index].slice(0, ply + 1) }) }}>
              {(white || ply === 0) && <small>{number}{white ? '.' : '…'}</small>}{san}
            </button>
          })}
        </div>
      </li>)}
    </ol>
    {preview && <div className={styles.preview}>
      <PuzzleBoard compact fen={preview.fen} orientation={orientation} lastMove={preview.last} label={`Position after ${previewMoves.at(-1)}`} />
      <button type="button" className={styles.closePreview} aria-label="Close preview" onClick={() => setSelected(null)}><X size={15} /></button>
    </div>}
  </section>
}

function replay(fen: string, moves: string[]): { fen: string; last: { from: Square; to: Square } } | null {
  const game = new Chess(fen)
  let last: { from: Square; to: Square } | null = null
  for (const san of moves) {
    const { from, to } = game.move(san)
    last = { from, to }
  }
  return last && { fen: game.fen(), last }
}
