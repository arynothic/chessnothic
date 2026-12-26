'use client'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { Chess, type Color, type Square } from 'chess.js'
import { Piece } from '@/components/pieces/Piece'
import { usePreferences } from '@/store/preferences'
import { pieceNames, positionOf, squareAt } from '@/utils/chess'
import { boardThemes } from '@/utils/themes'
import styles from './PuzzleTrainer.module.css'

export interface BoardMove { from: Square; to: Square; promotion?: string }
interface Drag { from: Square; x: number; y: number; size: number; fen: string }
const promotions = ['q', 'r', 'b', 'n'] as const

/** A small standalone board. Without `onMove` it only displays the position. */
export function PuzzleBoard({ fen, orientation, lastMove, onMove, feedback, hintFrom, hintTo, label = 'Puzzle board', compact = false }: {
  fen: string
  orientation: Color
  lastMove?: { from: Square; to: Square } | null
  onMove?: (move: BoardMove) => void
  feedback?: 'correct' | 'wrong' | null
  hintFrom?: Square
  hintTo?: Square
  label?: string
  /** Hides the coordinates, which crowd a small board. */
  compact?: boolean
}) {
  const { theme, pieces, coordinates } = usePreferences()
  const game = useMemo(() => new Chess(fen), [fen])
  const [selection, setSelection] = useState<{ square: Square; fen: string } | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [promoting, setPromoting] = useState<(BoardMove & { fen: string }) | null>(null)
  const [focus, setFocus] = useState(orientation === 'w' ? 52 : 11)
  const board = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const firstPromotion = useRef<HTMLButtonElement>(null)
  const gesture = useRef<{ id: number; from: Square; x: number; y: number; moved: boolean } | null>(null)
  const dropped = useRef<string | null>(null)

  const selected = selection?.fen === fen ? selection.square : null
  const dragging = drag?.fen === fen ? drag : null
  const pending = promoting?.fen === fen ? promoting : null
  const targets = selected && onMove ? game.moves({ square: selected, verbose: true }).map(move => move.to) : []
  const checked = game.isCheck() ? game.findPiece({ type: 'k', color: game.turn() })[0] : undefined
  const { from: lastFrom, to: lastTo } = lastMove ?? {}
  const showCoordinates = coordinates && !compact
  const palette = boardThemes[theme]

  useLayoutEffect(() => {
    if (!lastFrom || !lastTo) return
    const byHand = dropped.current === `${lastFrom}${lastTo}`
    dropped.current = null
    if (byHand || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const [a, b] = [positionOf(lastFrom, orientation), positionOf(lastTo, orientation)]
    layer.current?.querySelector(`[data-piece="${lastTo}"]`)?.animate(
      [{ transform: `translate(${(a.x - b.x) * 100}%, ${(a.y - b.y) * 100}%)` }, { transform: 'none' }],
      { duration: 200, easing: 'cubic-bezier(.2,.65,.35,1)' },
    )
  }, [fen, lastFrom, lastTo, orientation])
  useEffect(() => { if (pending) firstPromotion.current?.focus() }, [pending])

  function at(x: number, y: number) {
    const rect = board.current?.getBoundingClientRect()
    if (!rect || x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return null
    return squareAt(Math.floor((y - rect.top) / rect.height * 8) * 8 + Math.floor((x - rect.left) / rect.width * 8), orientation)
  }
  function attempt(from: Square, to: Square, byHand = false) {
    const move = game.moves({ square: from, verbose: true }).find(candidate => candidate.to === to)
    if (!move || !onMove) return false
    setSelection(null)
    if (move.promotion) setPromoting({ from, to, fen })
    else {
      dropped.current = byHand ? `${from}${to}` : null
      onMove({ from, to })
    }
    return true
  }
  function press(square: Square) {
    if (!onMove || pending) return
    if (selected && selected !== square && attempt(selected, square)) return
    setSelection(game.get(square)?.color === game.turn() && selected !== square ? { square, fen } : null)
  }
  function down(event: PointerEvent<HTMLDivElement>) {
    if (!onMove || pending || event.button !== 0) return
    const from = at(event.clientX, event.clientY)
    if (!from) return
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = { id: event.pointerId, from, x: event.clientX, y: event.clientY, moved: false }
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (active?.id !== event.pointerId || game.get(active.from)?.color !== game.turn()) return
    if (!active.moved && Math.hypot(event.clientX - active.x, event.clientY - active.y) <= 5) return
    active.moved = true
    const rect = event.currentTarget.getBoundingClientRect()
    setSelection({ square: active.from, fen })
    setDrag({ from: active.from, x: event.clientX - rect.left, y: event.clientY - rect.top, size: rect.width / 8, fen })
  }
  function up(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (active?.id !== event.pointerId) return
    const to = at(event.clientX, event.clientY)
    cancel()
    if (!to) return
    if (active.moved) attempt(active.from, to, true)
    else press(to)
  }
  function cancel() { gesture.current = null; setDrag(null) }
  function key(event: KeyboardEvent, index: number) {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); press(squareAt(index, orientation)); return }
    if (event.key === 'Escape') { setSelection(null); return }
    if (!(event.key in steps)) return
    event.preventDefault()
    const next = index + steps[event.key]
    if (next < 0 || next > 63 || (Math.abs(steps[event.key]) === 1 && Math.floor(next / 8) !== Math.floor(index / 8))) return
    setFocus(next)
    board.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus()
  }

  const target = pending && positionOf(pending.to, orientation)
  return <div ref={board} className={styles.board} role="group" aria-label={label} data-feedback={feedback ?? undefined} data-playable={onMove ? true : undefined}
    style={{ '--square-light': palette.light, '--square-dark': palette.dark } as CSSProperties}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onContextMenu={event => event.preventDefault()}>
    <div className={styles.squares}>
      {Array.from({ length: 64 }, (_, index) => {
        const square = squareAt(index, orientation)
        const piece = game.get(square)
        return <button type="button" key={square} className={styles.square} data-index={index} tabIndex={onMove && index === focus ? 0 : -1}
          data-shade={(Math.floor(index / 8) + index % 8) % 2 ? 'dark' : 'light'}
          data-last={square === lastFrom || square === lastTo || undefined} data-selected={square === selected || undefined}
          data-hint={square === hintFrom || square === hintTo || undefined} data-check={square === checked || undefined}
          data-target={targets.includes(square) ? piece ? 'capture' : 'move' : undefined}
          aria-label={`${square}${piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${pieceNames[piece.type]}` : ''}${square === hintFrom || square === hintTo ? ', hint' : ''}`}
          onFocus={() => setFocus(index)} onKeyDown={event => key(event, index)}
          onClick={event => { if (event.detail === 0) press(square) }}>
          {showCoordinates && index % 8 === 0 && <span aria-hidden="true" className={styles.rank}>{square[1]}</span>}
          {showCoordinates && index >= 56 && <span aria-hidden="true" className={styles.file}>{square[0]}</span>}
        </button>
      })}
    </div>
    <div ref={layer} className={styles.pieces} aria-hidden="true">
      {game.board().flat().map(piece => {
        if (!piece) return null
        const { x, y } = positionOf(piece.square, orientation)
        const held = dragging?.from === piece.square
        return <span key={piece.square} data-piece={piece.square} data-held={held || undefined}
          style={held ? { left: dragging.x - dragging.size / 2, top: dragging.y - dragging.size / 2 } : { left: `${x * 12.5}%`, top: `${y * 12.5}%` }}>
          <Piece type={piece.type} color={piece.color} theme={pieces} />
        </span>
      })}
    </div>
    {pending && target && <div className={styles.promotion} onPointerDown={event => { event.stopPropagation(); if (event.target === event.currentTarget) setPromoting(null) }}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setPromoting(null) } }}>
      <div role="group" aria-label="Promote pawn" style={{ left: `${target.x * 12.5}%`, [target.y === 7 ? 'bottom' : 'top']: 0 }}>
        {promotions.map((type, index) => <button type="button" key={type} ref={index ? undefined : firstPromotion} aria-label={`Promote to ${pieceNames[type]}`}
          onClick={() => { setPromoting(null); onMove?.({ from: pending.from, to: pending.to, promotion: type }) }}>
          <Piece type={type} color={game.turn()} theme={pieces} />
        </button>)}
      </div>
    </div>}
  </div>
}
