'use client'
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { MoveBadge, badges } from './MoveBadge'
import { isKeyMoment, scoreLabel, winPercent, type ReviewedMove } from './review'
import styles from './ReviewPanel.module.css'

const moveLabel = (move: ReviewedMove, number: number) => `${number}${move.color === 'w' ? '.' : '…'} ${move.san}`

export function EvalGraph({ scores, moves, cursor, onSeek, firstMoveNumber = 1 }: {
  /** White-side centipawns for every position, including the start. */
  scores: readonly number[]
  moves: readonly ReviewedMove[]
  cursor: number
  onSeek: (ply: number) => void
  firstMoveNumber?: number
}) {
  const plot = useRef<HTMLDivElement>(null)
  const scrubbing = useRef<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const last = Math.max(1, scores.length - 1)
  const chances = useMemo(() => scores.map(winPercent), [scores])
  const x = (ply: number) => ply / last * 100
  const line = useMemo(() => chances.map((chance, ply) => `${ply ? 'L' : 'M'}${(ply / last * 100).toFixed(2)} ${(100 - chance).toFixed(2)}`).join(''), [chances, last])
  const blackFirst = moves[0]?.color === 'b'
  const numberOf = (ply: number) => firstMoveNumber + Math.floor((ply - 1 + (blackFirst ? 1 : 0)) / 2)
  const describe = (ply: number) => {
    const move = moves[ply - 1]
    const chance = Math.round(chances[ply] ?? 50)
    return `${move ? `${moveLabel(move, numberOf(ply))}, ${badges[move.classification].label}` : 'Starting position'}. Evaluation ${scoreLabel(scores[ply] ?? 0)}, White ${chance}%`
  }

  function plyAt(event: PointerEvent) {
    const rect = plot.current?.getBoundingClientRect()
    if (!rect?.width) return 0
    return Math.max(0, Math.min(scores.length - 1, Math.round((event.clientX - rect.left) / rect.width * last)))
  }
  function press(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const ply = plyAt(event)
    scrubbing.current = ply
    setHover(ply)
    onSeek(ply)
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const ply = plyAt(event)
    setHover(ply)
    if (scrubbing.current !== null && scrubbing.current !== ply) { scrubbing.current = ply; onSeek(ply) }
  }
  function key(event: KeyboardEvent) {
    const steps: Record<string, number> = {
      ArrowLeft: cursor - 1, ArrowDown: cursor - 1, ArrowRight: cursor + 1, ArrowUp: cursor + 1,
      PageDown: cursor - 10, PageUp: cursor + 10, Home: 0, End: scores.length - 1,
    }
    if (!(event.key in steps)) return
    event.preventDefault()
    onSeek(Math.max(0, Math.min(scores.length - 1, steps[event.key])))
  }
  const shown = hover !== null && hover < scores.length ? hover : null
  const active = shown === null ? undefined : moves[shown - 1]
  const current = Math.min(cursor, scores.length - 1)

  return <div className={styles.graph}>
    <div ref={plot} className={styles.plot} role="slider" tabIndex={0} aria-label="Advantage graph. Move through the game"
      aria-valuemin={0} aria-valuemax={scores.length - 1} aria-valuenow={current} aria-valuetext={describe(current)}
      onPointerDown={press} onPointerMove={move} onPointerUp={() => { scrubbing.current = null }}
      onPointerCancel={() => { scrubbing.current = null; setHover(null) }}
      onPointerLeave={() => { if (scrubbing.current === null) setHover(null) }} onKeyDown={key}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path className={styles.whiteArea} d={`${line}L${x(scores.length - 1)} 100L0 100Z`} />
        <path className={styles.midline} d="M0 50H100" vectorEffect="non-scaling-stroke" />
        <path className={styles.evalLine} d={line} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className={styles.sideLabel} data-side="black" aria-hidden="true">Black</span>
      <span className={styles.sideLabel} data-side="white" aria-hidden="true">White</span>
      <i className={styles.cursorLine} style={{ left: `${x(current)}%` }} />
      <i className={styles.cursorDot} style={{ left: `${x(current)}%`, top: `${100 - (chances[current] ?? 50)}%` }} />
      {moves.filter(isKeyMoment).map(item => <span key={item.ply} className={styles.marker} style={{ left: `${x(item.ply)}%`, top: `${100 - chances[item.ply]}%` }} aria-hidden="true">
        <MoveBadge classification={item.classification} size={13} decorative />
      </span>)}
      {shown !== null && <>
        <i className={styles.hoverLine} style={{ left: `${x(shown)}%` }} />
        <div className={styles.tooltip} style={{ left: `clamp(70px, ${x(shown)}%, calc(100% - 70px))` }} aria-hidden="true">
          <strong>{active ? moveLabel(active, numberOf(shown)) : 'Start'}<b>{scoreLabel(scores[shown])}</b></strong>
          {active && <MoveBadge classification={active.classification} size={14} showLabel />}
          <span>White {Math.round(chances[shown])}% · Black {100 - Math.round(chances[shown])}%</span>
        </div>
      </>}
    </div>
  </div>
}
