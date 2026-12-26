'use client'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Clock3, Crown, Equal, Flag, Hash } from 'lucide-react'
import type { Color, Square as SquareName } from 'chess.js'
import { useGame } from '@/store/game'
import { usePreferences } from '@/store/preferences'
import { useAnnotations, type Annotation } from '@/store/annotations'
import { gameAt, opposite, pieceAfter, pieceNames, positionOf, squareAt } from '@/utils/chess'
import { boardThemes } from '@/utils/themes'
import { unlockAudio } from '@/utils/sound'
import { Square } from './Square'
import { PieceLayer, reducedMotion, type Drop } from './PieceLayer'
import { Piece } from '@/components/pieces/Piece'
import { PromotionPicker, type Promotion } from './PromotionPicker'
import { AnnotationOverlay } from './AnnotationOverlay'

interface Gesture { id: number; from: SquareName; x: number; y: number; size: number; moved: boolean; marking?: Annotation }
interface Pending { from: SquareName; to: SquareName; color: Color; key: string }
interface Lift { from: SquareName; x: number; y: number; size: number; touch: boolean; key: string }
interface Release { x: number; y: number }
const markColor = (event: PointerEvent) => event.shiftKey ? '#4b994b' : event.altKey ? '#477fc4' : event.ctrlKey ? '#d79532' : '#d04f47'

export function Chessboard() {
  const { history, start, cursor, orientation, setup, result, human, premoves, play, enqueuePremove, clearPremoves, session } = useGame()
  const { theme, pieces, coordinates, sound, autoQueen, showLegalMoves, animationSpeed, premoveEnabled } = usePreferences()
  const position = useMemo(() => gameAt(start, history, cursor), [start, history, cursor])
  const key = `${session}:${cursor}:${position.fen()}:${orientation}`
  const [selection, setSelection] = useState<{ square: SquareName; key: string } | null>(null)
  const [promotion, setPromotion] = useState<Pending | null>(null)
  const [drag, setDrag] = useState<Lift | null>(null)
  const [over, setOver] = useState<SquareName | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const lifted = useRef<HTMLDivElement>(null)
  const activeDrag = drag?.key === key ? drag : null
  const pending = promotion?.key === key ? promotion : null
  const selected = selection?.key === key ? selection.square : null
  const board = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const last = history[cursor - 1]
  const latest = cursor === history.length
  const mayPlay = setup.mode === 'analysis' ? !result || !latest : latest && !result
  const waiting = setup.mode === 'bot' && position.turn() !== human
  const canQueue = waiting && premoveEnabled
  const side = waiting ? human : position.turn()
  const activePremoves = canQueue ? premoves : []
  const pieceAt = (sq: SquareName) => waiting ? pieceAfter(position, activePremoves, sq) : position.get(sq)
  const origin = activeDrag?.from ?? selected
  const hints = useMemo(() => origin && !waiting && mayPlay ? position.moves({ square: origin, verbose: true }) : [], [position, origin, waiting, mayPlay])
  const king = (color: Color) => position.board().flat().find(piece => piece?.color === color && piece.type === 'k')?.square
  const checked = position.isCheck() ? king(position.turn()) : undefined
  const finished = latest ? result : null
  const winner = finished?.winner && king(finished.winner)
  const loser = finished?.winner && king(opposite(finished.winner))
  const LossIcon = finished?.title === 'Checkmate' ? Hash : finished?.title === 'Resignation' ? Flag : Clock3
  const marks = !finished ? [] : finished.winner
    ? [{ square: winner, tone: 'won', Icon: Crown }, { square: loser, tone: 'lost', Icon: LossIcon }]
    : [{ square: king('w'), tone: 'drawn', Icon: Equal }, { square: king('b'), tone: 'drawn', Icon: Equal }]
  const draggedPiece = activeDrag ? pieceAt(activeDrag.from) : undefined
  const palette = boardThemes[theme]

  useEffect(() => {
    if (!pending) return
    const cancel = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && !board.current?.contains(event.target)) setPromotion(null)
    }
    document.addEventListener('pointerdown', cancel)
    return () => document.removeEventListener('pointerdown', cancel)
  }, [pending])

  // Turning the board or starting a game settles the new position in as one piece.
  const scene = useRef({ orientation, session })
  useLayoutEffect(() => {
    const old = scene.current
    scene.current = { orientation, session }
    if ((old.orientation === orientation && old.session === session) || animationSpeed === 'instant') return
    const scale = animationSpeed === 'fast' ? .55 : animationSpeed === 'slow' ? 1.6 : 1
    const [grid, layer] = ['.square-grid', '.piece-layer'].map(name => board.current?.querySelector(name))
    grid?.animate({ opacity: [.45, 1] }, { duration: 220 * scale, easing: 'ease-out' })
    layer?.animate(reducedMotion() ? { opacity: [0, 1] } : { opacity: [0, 1], scale: ['.97', '1'] }, { duration: 260 * scale, easing: 'cubic-bezier(.2, 0, 0, 1)' })
  }, [animationSpeed, orientation, session])

  function at(x: number, y: number) {
    const rect = board.current?.getBoundingClientRect()
    if (!rect || x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return null
    return squareAt(Math.floor((y - rect.top) / rect.height * 8) * 8 + Math.floor((x - rect.left) / rect.width * 8), orientation)
  }
  function release(event: PointerEvent): Release {
    const rect = board.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return { x: (event.clientX - rect.left) / rect.width * 8 - .5, y: (event.clientY - rect.top) / rect.height * 8 - .5 }
  }
  function send(from: SquareName, to: SquareName, promotion?: Promotion, point?: Release) {
    if (waiting) {
      if (!canQueue) return false
      const accepted = enqueuePremove({ from, to, promotion })
      if (accepted && point) setDrop({ square: from, ...point })
      return accepted
    }
    const move = position.moves({ square: from, verbose: true }).find(candidate => candidate.to === to && candidate.promotion === promotion)
    if (!move) return false
    if (point) setDrop({ square: to, ...point, after: move.after })
    return play(move)
  }
  function attempt(from: SquareName, to: SquareName, point?: Release, shiftKey = false) {
    const piece = pieceAt(from)
    if (!piece || from === to || !mayPlay) return false
    if (waiting) {
      if (!canQueue || pieceAt(to)?.color === piece.color) return false
    }
    const promotes = piece.type === 'p' && to[1] === (piece.color === 'w' ? '8' : '1')
    if (promotes && (waiting || position.moves({ square: from, verbose: true }).some(move => move.to === to))) {
      if (autoQueen && !shiftKey) return send(from, to, 'q', point)
      setPromotion({ from, to, color: piece.color, key })
      if (point) setDrop({ square: to, ...point })
      return true
    }
    return send(from, to, undefined, point)
  }
  function press(square: SquareName, shiftKey = false) {
    if (!mayPlay || pending) return
    if (selected && selected !== square && attempt(selected, square, undefined, shiftKey)) { setSelection(null); return }
    if (premoves.length) clearPremoves()
    const canSelect = (!waiting || canQueue) && pieceAt(square)?.color === side
    setSelection(canSelect && selected !== square ? { square, key } : null)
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
    // A mouse lifts the piece at once. A finger waits for movement so taps stay calm.
    if (!marking && event.pointerType !== 'touch' && mayPlay && (!waiting || canQueue) && pieceAt(from)?.color === side) lift(event, gesture.current)
  }
  function lift(event: PointerEvent, active: Gesture) {
    setDrag({ from: active.from, x: event.clientX, y: event.clientY, size: active.size, touch: event.pointerType === 'touch', key })
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (!active || active.id !== event.pointerId) return
    if (active.marking) {
      const to = at(event.clientX, event.clientY)
      useAnnotations.getState().preview(to ? { ...active.marking, to } : null)
    } else if (mayPlay && (!waiting || canQueue) && pieceAt(active.from)?.color === side && (active.moved || Math.hypot(event.clientX - active.x, event.clientY - active.y) > 5)) {
      if (!active.moved) {
        active.moved = true
        setSelection({ square: active.from, key })
      }
      if (activeDrag?.from !== active.from) lift(event, active)
      // The piece follows the pointer outside React, so a drag never re-renders the board.
      if (lifted.current) lifted.current.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`
      const target = at(event.clientX, event.clientY)
      const legal = target && target !== active.from && (waiting ? pieceAt(target)?.color !== side : hints.some(move => move.to === target)) ? target : null
      if (legal !== over) setOver(legal)
    }
  }
  function cancel() {
    gesture.current = null
    setDrag(null)
    setOver(null)
    useAnnotations.getState().preview(null)
  }
  function up(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (!active || active.id !== event.pointerId) return
    const to = at(event.clientX, event.clientY)
    const point = activeDrag ? release(event) : undefined
    cancel()
    if (!to) {
      if (point && !active.marking) setDrop({ square: active.from, ...point })
      return
    }
    if (active.marking) useAnnotations.getState().toggle({ ...active.marking, to })
    else if (active.moved) {
      if (attempt(active.from, to, point, event.shiftKey)) setSelection(null)
      else if (point) setDrop({ square: active.from, ...point, illegal: to !== active.from })
    } else {
      if (point) setDrop({ square: active.from, ...point })
      press(to, event.shiftKey)
    }
  }
  return <div ref={board} className={`chessboard ${'grain' in palette ? 'wood-grain' : ''}`} aria-label="Chessboard" role="group"
    style={{ '--square-light': palette.light, '--square-dark': palette.dark, '--square-highlight': palette.highlight, '--square-ring': palette.ring, '--ink-on-light': palette.inkOnLight, '--ink-on-dark': palette.inkOnDark } as CSSProperties}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel}
    onContextMenu={event => event.preventDefault()}>
    <div className="square-grid">
      {Array.from({ length: 64 }, (_, index) => {
        const square = squareAt(index, orientation)
        const piece = position.get(square)
        return <Square key={square} name={square} light={(Math.floor(index / 8) + index % 8) % 2 === 0}
          label={piece ? `${square}, ${piece.color === 'w' ? 'white' : 'black'} ${pieceNames[piece.type]}` : square}
          rank={coordinates && index % 8 === 0 ? square[1] : undefined}
          file={coordinates && index >= 56 ? square[0] : undefined}
          classes={[
            origin === square && 'selected-square',
            (last?.from === square || last?.to === square) && 'last-square',
            activePremoves.some(move => move.from === square || move.to === square) && 'premove-square',
            checked === square && 'check-square',
            winner === square && 'victory-square',
            loser === square && 'defeat-square',
          ].filter(Boolean).join(' ')}
          hint={showLegalMoves && hints.some(move => move.to === square) ? piece ? 'capture' : 'move' : undefined}
          over={activeDrag !== null && over === square}
          onPress={() => { useAnnotations.getState().clear(); if (sound) unlockAudio(); press(square) }} />
      })}
    </div>
    <PieceLayer game={position} history={history} cursor={cursor} session={session} orientation={orientation} theme={pieces}
      animationSpeed={animationSpeed} hidden={activeDrag?.from} drop={drop} placed={pending} mated={finished?.title === 'Checkmate' ? loser : undefined} />
    {marks.map(({ square, tone, Icon }) => {
      if (!square) return null
      const { x, y } = positionOf(square, orientation)
      return <span key={`${session}-${square}`} aria-hidden="true" className={`result-mark ${tone} ${x === 7 ? 'edge' : ''} ${y === 0 ? 'top' : ''}`} style={{ left: `${(x + 1) * 12.5}%`, top: `${y * 12.5}%` }}><Icon strokeWidth={2.6} /></span>
    })}
    <AnnotationOverlay orientation={orientation} />
    {activeDrag && draggedPiece && <div ref={lifted} className={`drag-piece ${activeDrag.touch ? 'by-touch' : ''}`} style={{ width: activeDrag.size, height: activeDrag.size, transform: `translate3d(${activeDrag.x}px, ${activeDrag.y}px, 0)` }}><span><Piece type={draggedPiece.type} color={draggedPiece.color} theme={pieces} /></span></div>}
    {pending && <PromotionPicker target={pending.to} color={pending.color} orientation={orientation} theme={pieces}
      choose={type => { send(pending.from, pending.to, type); setPromotion(null); setSelection(null) }} cancel={() => setPromotion(null)} />}
  </div>
}
