'use client'
import { useLayoutEffect, useRef } from 'react'
import type { Chess, Color, Move, Square } from 'chess.js'
import type { AnimationSpeed } from '@/store/preferences'
import { Piece, type PieceTheme } from '@/components/pieces/Piece'
import { opposite, positionOf } from '@/utils/chess'

const speedScale: Record<AnimationSpeed, number> = { instant: 0, fast: .55, normal: 1, slow: 1.6 }

/** Where a dragged piece was released, in squares from the board's top left. */
export interface Drop { square: Square; x: number; y: number; after?: string; illegal?: boolean }
export interface Placement { from: Square; to: Square }

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* A lightly damped spring (under 1% overshoot), matching --ease-spring in globals.css. */
const spring = () => CSS.supports('animation-timing-function', 'linear(0, 1)')
  ? 'linear(0, .081, .25, .434, .599, .731, .83, .899, .945, .974, .99, .999, 1.004, 1.005, 1.005, 1.004, 1.003, 1.002, 1.002, 1.001, 1)'
  : 'cubic-bezier(.2, .8, .2, 1)'
const fadeIn = (node: Element) => node.animate({ opacity: [.25, 1] }, { duration: 120, easing: 'ease-out' })

function glide(node: Element | null | undefined, dx: number, dy: number, scale: number, lift = 1.07) {
  if (!node || (!dx && !dy) || scale === 0) return 0
  if (reducedMotion()) { fadeIn(node); return 0 }
  const duration = Math.min(300, 210 + Math.hypot(dx, dy) * 13) * scale
  node.animate({ translate: [`${dx * 100}% ${dy * 100}%`, '0% 0%'], zIndex: [3, 3] }, { duration, easing: spring() })
  node.animate({ scale: ['1', String(lift), '1'] }, { duration, easing: 'ease-in-out' })
  return duration
}
/** Ease a released piece from the pointer to its square. */
function settle(node: Element | null | undefined, drop: Drop, orientation: Color, scale: number) {
  if (!node || scale === 0) return
  if (reducedMotion()) { fadeIn(node); return }
  const home = positionOf(drop.square, orientation)
  const dx = drop.x - home.x
  const dy = drop.y - home.y
  const duration = Math.min(280, 130 + Math.hypot(dx, dy) * 32) * scale
  node.animate({ translate: [`${dx * 100}% ${dy * 100}%`, '0% 0%'], zIndex: [3, 3] }, { duration, easing: spring() })
  node.animate({ scale: ['1.14', '1'] }, { duration, easing: 'ease-out' })
  if (drop.illegal) node.animate(
    { transform: ['translateX(0)', 'translateX(-5%)', 'translateX(4%)', 'translateX(-2%)', 'translateX(0)'] },
    { duration: 220 * scale, delay: duration * .7, easing: 'ease-out' },
  )
}
const captureSquare = (move: Move) => (move.isEnPassant() ? move.to[0] + move.from[1] : move.to) as Square

export function PieceLayer({ game, history, cursor, session, orientation, theme, animationSpeed = 'normal', hidden, drop, placed, mated }: {
  game: Chess; history: Move[]; cursor: number; session: number; orientation: Color; theme: PieceTheme
  animationSpeed?: AnimationSpeed; hidden?: Square; drop: Drop | null; placed: Placement | null; mated?: Square
}) {
  const layer = useRef<HTMLDivElement>(null)
  const previous = useRef({ cursor, orientation, history, session, drop, placed, mated })
  const last = history[cursor - 1]
  useLayoutEffect(() => {
    const old = previous.current
    previous.current = { cursor, orientation, history, session, drop, placed, mated }
    const root = layer.current
    if (!root || old.session !== session || old.orientation !== orientation) return
    const scale = speedScale[animationSpeed]
    const find = (square: Square) => root.querySelector(`[data-piece="${square}"]`)
    const slide = (from: Square, to: Square) => {
      const start = positionOf(from, orientation)
      const end = positionOf(to, orientation)
      return glide(find(to), start.x - end.x, start.y - end.y, scale)
    }
    const dropped = drop && drop !== old.drop ? drop : null
    if (dropped) settle(find(dropped.square), dropped, orientation, scale)
    if (placed && !old.placed && dropped?.square !== placed.to) slide(placed.from, placed.to)
    if (!placed && old.placed && old.cursor === cursor) slide(old.placed.to, old.placed.from)

    const step = cursor - old.cursor
    const shared = Math.min(cursor, old.cursor) - 1
    // Two plies arrive together when a premove answers the bot. Longer jumps cut straight there.
    if (step && Math.abs(step) <= 2 && history[shared] === old.history[shared]) {
      const backward = step < 0
      const moves = backward ? old.history.slice(cursor, old.cursor) : history.slice(old.cursor, cursor)
      moves.forEach((move, index) => {
        if (moves.some((later, i) => backward ? i < index && later.to === move.from : i > index && later.to === move.to)) return
        const from = backward ? move.to : move.from
        const to = backward ? move.from : move.to
        const landed = !backward && (dropped?.after === move.after || (old.placed?.to === move.to && !!move.promotion))
        const duration = landed ? 0 : slide(from, to)
        if (landed && move.promotion && scale > 0 && !reducedMotion()) find(to)?.animate({ scale: ['.8', '1'], opacity: [.4, 1] }, { duration: 220 * scale, easing: spring() })
        if (move.isKingsideCastle() || move.isQueensideCastle()) {
          const [corner, inner] = (move.isKingsideCastle() ? ['h', 'f'] : ['a', 'd']).map(file => file + move.from[1] as Square)
          if (backward) slide(inner, corner)
          else slide(corner, inner)
        }
        if (!move.captured || scale === 0) return
        if (backward) { const back = find(captureSquare(move)); if (back) fadeIn(back) }
        else if (move === history[cursor - 1]) {
          root.querySelector('[data-ghost]')?.animate(
            reducedMotion() ? { opacity: [1, 0] } : { opacity: [1, 0], scale: ['1', '.62'] },
            { duration: 170 * scale, delay: duration * .3, easing: 'ease-out', fill: 'backwards' },
          )
        }
      })
    }
    if (mated && !old.mated && scale > 0 && !reducedMotion()) find(mated)?.animate(
      { rotate: ['0deg', '-9deg', '7deg', '-4deg', '2deg', '0deg'] }, { duration: 460 * scale, delay: 240 * scale, easing: 'ease-out' },
    )
  }, [animationSpeed, cursor, drop, history, mated, orientation, placed, session])
  const at = (square: Square) => {
    const { x, y } = positionOf(square, orientation)
    return { left: `${x * 12.5}%`, top: `${y * 12.5}%` }
  }
  return <div ref={layer} className="piece-layer" aria-hidden="true">
    {last?.captured && <span key={`ghost-${session}-${cursor}`} data-ghost="" className="board-piece capture-ghost" style={at(captureSquare(last))}>
      <Piece type={last.captured} color={opposite(last.color)} theme={theme} />
    </span>}
    {game.board().flat().map(piece => {
      if (!piece || piece.square === hidden || piece.square === placed?.to) return null
      const square = piece.square === placed?.from ? placed.to : piece.square
      return <span key={square + piece.color + piece.type} data-piece={square} className="board-piece" style={at(square)}>
        <Piece type={piece.type} color={piece.color} theme={theme} />
      </span>
    })}
  </div>
}
