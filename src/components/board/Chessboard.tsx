'use client'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { Color, Square as SquareName } from 'chess.js'
import { useGame } from '@/store/game'
import { usePreferences } from '@/store/preferences'
import { useAnnotations, type Annotation } from '@/store/annotations'
import { gameAt, pieceNames, squareAt } from '@/utils/chess'
import { boardThemes } from '@/utils/themes'
import { unlockAudio } from '@/utils/sound'
import { Square } from './Square'
import { PieceLayer } from './PieceLayer'
import { Piece } from '@/components/pieces/Piece'
import { PromotionPicker, type Promotion } from './PromotionPicker'
import { AnnotationOverlay } from './AnnotationOverlay'

interface Gesture { id: number; from: SquareName; x: number; y: number; size: number; moved: boolean; marking?: Annotation }
interface Pending { from: SquareName; to: SquareName; color: Color; key: string }
const markColor = (event: PointerEvent) => event.shiftKey ? '#4b994b' : event.altKey ? '#477fc4' : event.ctrlKey ? '#d79532' : '#d04f47'

export function Chessboard() {
  const { history, start, cursor, orientation, setup, result, human, premove, play, queue, session } = useGame()
  const { theme, pieces, coordinates, sound } = usePreferences()
  const position = useMemo(() => gameAt(start, history, cursor), [start, history, cursor])
  const key = `${session}:${cursor}:${position.fen()}:${orientation}`
  const [selection, setSelection] = useState<{ square: SquareName; key: string } | null>(null)
  const [promotion, setPromotion] = useState<Pending | null>(null)
  const [drag, setDrag] = useState<{ from: SquareName; x: number; y: number; size: number; key: string } | null>(null)
  const activeDrag = drag?.key === key ? drag : null
  const pending = promotion?.key === key ? promotion : null
  const selected = selection?.key === key ? selection.square : null
  const board = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [skipAnimation, setSkipAnimation] = useState<string | null>(null)
  const last = history[cursor - 1]
  const latest = cursor === history.length
  const mayPlay = setup.mode === 'analysis' ? !result || !latest : latest && !result
  const waiting = setup.mode === 'bot' && position.turn() !== human
  const side = waiting ? human : position.turn()
  const hints = useMemo(() => selected && !waiting && mayPlay ? position.moves({ square: selected, verbose: true }) : [], [position, selected, waiting, mayPlay])
  const checked = position.isCheck() ? position.board().flat().find(piece => piece?.color === position.turn() && piece.type === 'k')?.square : undefined
  const draggedPiece = activeDrag ? position.get(activeDrag.from) : undefined
  const palette = boardThemes[theme]

  useEffect(() => {
    if (!pending) return
    const cancel = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && !board.current?.contains(event.target)) setPromotion(null)
    }
    document.addEventListener('pointerdown', cancel)
    return () => document.removeEventListener('pointerdown', cancel)
  }, [pending])

  function at(x: number, y: number) {
    const rect = board.current?.getBoundingClientRect()
    if (!rect || x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return null
    return squareAt(Math.floor((y - rect.top) / rect.height * 8) * 8 + Math.floor((x - rect.left) / rect.width * 8), orientation)
  }
  function send(from: SquareName, to: SquareName, promotion?: Promotion, dragged = false) {
    if (waiting) { queue({ from, to, promotion }); return true }
    const move = position.moves({ square: from, verbose: true }).find(candidate => candidate.to === to && candidate.promotion === promotion)
    if (!move) return false
    if (dragged) setSkipAnimation(move.after)
    return play(move)
  }
  function attempt(from: SquareName, to: SquareName, dragged = false) {
    const piece = position.get(from)
    if (!piece || from === to || !mayPlay) return false
    if (waiting && position.get(to)?.color === piece.color) return false
    const promotes = piece.type === 'p' && to[1] === (piece.color === 'w' ? '8' : '1')
    if (promotes && (waiting || position.moves({ square: from, verbose: true }).some(move => move.to === to))) {
      setPromotion({ from, to, color: piece.color, key })
      return true
    }
    return send(from, to, undefined, dragged)
  }
  function press(square: SquareName) {
    if (!mayPlay || pending) return
    if (selected && selected !== square && attempt(selected, square)) { setSelection(null); return }
    if (premove) queue(null)
    setSelection(position.get(square)?.color === side && selected !== square ? { square, key } : null)
  }
  function down(event: PointerEvent<HTMLDivElement>) {
    if (pending || (event.button !== 0 && event.button !== 2)) return
    const from = at(event.clientX, event.clientY)
    if (!from) return
    if (event.button === 0) {
      useAnnotations.getState().clear()
      if (sound) unlockAudio()
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    const marking = event.button === 2 ? { from, to: from, color: markColor(event) } : undefined
    gesture.current = { id: event.pointerId, from, x: event.clientX, y: event.clientY, size: event.currentTarget.clientWidth / 8, marking, moved: false }
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (!active || active.id !== event.pointerId) return
    if (active.marking) {
      const to = at(event.clientX, event.clientY)
      useAnnotations.getState().preview(to ? { ...active.marking, to } : null)
    } else if (mayPlay && position.get(active.from)?.color === side && (active.moved || Math.hypot(event.clientX - active.x, event.clientY - active.y) > 5)) {
      active.moved = true
      setSelection({ square: active.from, key })
      setDrag({ from: active.from, x: event.clientX, y: event.clientY, size: active.size, key })
    }
  }
  function cancel() {
    gesture.current = null
    setDrag(null)
    useAnnotations.getState().preview(null)
  }
  function up(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (!active || active.id !== event.pointerId) return
    const to = at(event.clientX, event.clientY)
    cancel()
    if (!to) return
    if (active.marking) useAnnotations.getState().toggle({ ...active.marking, to })
    else if (active.moved) {
      if (attempt(active.from, to, true)) setSelection(null)
    } else press(to)
  }
  return <div ref={board} className="chessboard" aria-label="Chessboard" role="group"
    style={{ '--square-light': palette.light, '--square-dark': palette.dark } as CSSProperties}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel}
    onContextMenu={event => event.preventDefault()}>
    <div className="square-grid">
      {Array.from({ length: 64 }, (_, index) => {
        const square = squareAt(index, orientation)
        const piece = position.get(square)
        return <Square key={square} light={(Math.floor(index / 8) + index % 8) % 2 === 0}
          label={piece ? `${square}, ${piece.color === 'w' ? 'white' : 'black'} ${pieceNames[piece.type]}` : square}
          rank={coordinates && index % 8 === 0 ? square[1] : undefined}
          file={coordinates && index >= 56 ? square[0] : undefined}
          classes={[
            selected === square && 'selected-square',
            (last?.from === square || last?.to === square) && 'last-square',
            (premove?.from === square || premove?.to === square) && 'premove-square',
            checked === square && 'check-square',
          ].filter(Boolean).join(' ')}
          hint={hints.some(move => move.to === square) ? piece ? 'capture' : 'move' : undefined}
          onPress={() => { useAnnotations.getState().clear(); if (sound) unlockAudio(); press(square) }} />
      })}
    </div>
    <PieceLayer game={position} history={history} cursor={cursor} orientation={orientation} theme={pieces} hidden={activeDrag?.from} skipAnimation={skipAnimation} />
    <AnnotationOverlay orientation={orientation} />
    {activeDrag && draggedPiece && <div className="drag-piece" style={{ left: activeDrag.x, top: activeDrag.y, width: activeDrag.size, height: activeDrag.size }}><Piece type={draggedPiece.type} color={draggedPiece.color} theme={pieces} /></div>}
    {pending && <PromotionPicker target={pending.to} color={pending.color} orientation={orientation} theme={pieces}
      choose={type => { send(pending.from, pending.to, type); setPromotion(null); setSelection(null) }} cancel={() => setPromotion(null)} />}
  </div>
}
