import type { Color, PieceSymbol } from 'chess.js'
import { memo, useId } from 'react'

export const pieceThemes = { classic: 'Classic', flat: 'Flat', neo: 'Neo', obsidian: 'Obsidian' }
export type PieceTheme = keyof typeof pieceThemes

/* Every piece is a stack of turned parts, drawn base first. An outline pass under the
   whole stack gives one heavy silhouette; the fill pass above it draws the seams. */
const foot = 'M11.2 40.4c-1.1 0-1.9-.8-1.9-1.8v-.8c0-2 1.6-3.5 3.7-3.5h19c2.1 0 3.7 1.5 3.7 3.5v.8c0 1-.8 1.8-1.9 1.8Z'
const pawnFoot = 'M13 40.4c-1.1 0-1.9-.8-1.9-1.8v-.6c0-2 1.6-3.5 3.6-3.5h15.6c2 0 3.6 1.5 3.6 3.5v.6c0 1-.8 1.8-1.9 1.8Z'
const collar = (x: number, y: number, height = 2.8) => {
  const r = height / 2
  const width = 45 - 2 * x - height
  return `M${x + r} ${y}h${width}a${r} ${r} 0 0 1 0 ${height}h${-width}a${r} ${r} 0 0 1 0 ${-height}Z`
}
const ball = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`

const parts: Record<PieceSymbol, string[]> = {
  p: [
    'M14.4 34.7c.4-4.7 4.5-6.3 5.1-13.2h6c.6 6.9 4.7 8.5 5.1 13.2Z',
    pawnFoot, ball(22.5, 14.2, 6), collar(15.9, 19.7),
  ],
  n: [
    'M13.7 34.7c-.4-5 3.2-7.7 6.9-11.2-1.8.1-3.2.6-4.5 1.5-1.5 1-2.5 2.3-4.3 2.1-2-.2-3.7-2-3.5-4 .2-2.2 2.6-4.2 3.9-6.7 1-1.9 1.6-3.9 3.3-5.5l.2-4.9 4.2 2.7c8-.6 13.9 5.2 13.9 15.2 0 4.6-1.1 7.6-1.8 10.8Z',
    foot,
  ],
  b: [
    'M13.4 34.7c.6-4 4.9-5 5.5-9.5h7.2c.6 4.5 4.9 5.5 5.5 9.5Z',
    foot, ball(22.5, 6.7, 2.3),
    'M22.5 8.4c-4.9 3.6-7.2 7.2-7.2 10.7 0 2.7 1.3 4.7 3.4 5.9h7.6c2.1-1.2 3.4-3.2 3.4-5.9 0-3.5-2.3-7.1-7.2-10.7Z',
    collar(15.2, 24),
  ],
  r: [
    'M13.8 34.7l1.5-16h14.4l1.5 16Z', foot,
    'M11.6 7.6h5v3.5h3.5V7.6h4.8v3.5h3.5V7.6h5v8.2c0 .7-.2 1.2-.7 1.7l-2.3 2.3H14.6l-2.3-2.3c-.5-.5-.7-1-.7-1.7Z',
  ],
  q: [
    'M13.1 34.7c.8-3.6 2.6-5 2.8-9h13.2c.2 4 2 5.4 2.8 9Z', foot,
    'M14.6 26.2 8.6 13.5l7 5.3.3-9 4.5 7.5 2.1-9.2 2.1 9.2 4.5-7.5.3 9 7-5.3-6 12.7Z',
    ball(8.4, 12.4, 2), ball(15.7, 8.8, 2), ball(22.5, 7.2, 2.1), ball(29.3, 8.8, 2), ball(36.6, 12.4, 2),
    collar(13.5, 25),
  ],
  k: [
    'M13.1 34.7c.8-3.6 2.6-5 2.8-9h13.2c.2 4 2 5.4 2.8 9Z', foot,
    'M20.9 3.4h3.2v2.7h2.8v3.1h-2.8v5h-3.2v-5h-2.8V6.1h2.8Z',
    'M15.3 26.2c-3.7-3.7-5.8-7.3-4.6-10.4 1.3-3.2 5.9-3.7 11.8-3.7s10.5.5 11.8 3.7c1.2 3.1-.9 6.7-4.6 10.4Z',
    collar(13.5, 25),
  ],
}
/* Carved lines and the lit left edge. */
const carving: Partial<Record<PieceSymbol, string>> = {
  n: 'M22.3 12.2c4.7 1.4 7.3 6 7 12.8M20.6 23.5c1.8-.8 3-2 3.5-3.8M10.9 23.3l.9-.7',
  b: 'M25 12.8l-3.5 5.5',
  r: 'M15.1 21.3h14.8',
  k: 'M22.5 15.2v7.6',
}
const shine: Record<PieceSymbol, string> = {
  p: 'M18.9 13.4a3.7 3.7 0 0 1 2.7-2.9M14.3 37.2h7',
  n: 'M14.6 17.5c.8-1.7 1.4-3.4 2.8-4.7M12.8 37h8',
  b: 'M18.2 19c.1-1.8 1-3.7 2.5-5.5M12.8 37h8',
  r: 'M14 10v5.3M12.8 37h8',
  q: 'M17 23.2l-2.2-3.8M12.8 37h8',
  k: 'M14.9 20.6c-1-1.5-1.5-2.9-1-3.9.4-.9 1.3-1.3 2.6-1.6M12.8 37h8',
}

interface Finish { outline: string; weight: number; seam: string; seamWidth: number; stops: [string, string, string]; carve: string; shine: string }
const finishes: Record<PieceTheme, Record<Color, Finish>> = {
  classic: {
    w: { outline: '#2a241b', weight: 3.4, seam: '#8a7857', seamWidth: .9, stops: ['#fffdf5', '#f6ecd6', '#d3c19c'], carve: '#7c6a49', shine: '#ffffff' },
    b: { outline: '#0c0c0f', weight: 3.4, seam: '#7f7f88', seamWidth: .75, stops: ['#63646d', '#3b3c43', '#1d1d22'], carve: '#a9aab4', shine: '#b9bac6' },
  },
  flat: {
    w: { outline: '#2b2a2f', weight: 3, seam: '#f8f4ea', seamWidth: .5, stops: ['#f8f4ea', '#f8f4ea', '#f8f4ea'], carve: '#6c675e', shine: 'none' },
    b: { outline: '#0e0e11', weight: 3, seam: '#3e4047', seamWidth: .5, stops: ['#3e4047', '#3e4047', '#3e4047'], carve: '#b4b6c0', shine: 'none' },
  },
  neo: {
    w: { outline: '#3c3b40', weight: 4.6, seam: '', seamWidth: 1.9, stops: ['#ffffff', '#fbfafa', '#cfcdd2'], carve: '#77747f', shine: 'none' },
    b: { outline: '#17161a', weight: 4.6, seam: '', seamWidth: 1.9, stops: ['#5b5862', '#4d4a54', '#312f36'], carve: '#c6c2cc', shine: '#918d99' },
  },
  obsidian: {
    w: { outline: '#15171d', weight: 3.6, seam: '#a7a295', seamWidth: .6, stops: ['#ffffff', '#fbf7ec', '#e2dac6'], carve: '#34363f', shine: '#ffffff' },
    b: { outline: '#030406', weight: 3.6, seam: '#8f9bb8', seamWidth: .8, stops: ['#39404f', '#12151c', '#07080b'], carve: '#aebbd9', shine: '#dfe8ff' },
  },
}
const mini: Record<Color, Finish> = {
  w: { ...finishes.flat.w, outline: '#1b1b20', weight: 2.4 },
  b: { ...finishes.flat.b, outline: '#a2a5b6', weight: 3.4 },
}

export const Piece = memo(function Piece({ type, color, theme = 'classic', mini: small = false, tint = false }: {
  type: PieceSymbol; color: Color; theme?: PieceTheme; mini?: boolean
  /** Draw a one-color emblem in the current text color. */
  tint?: boolean
}) {
  const id = useId()
  if (tint) {
    return <svg viewBox="0 0 45 45" aria-hidden="true" className="piece-emblem" strokeLinecap="round" strokeLinejoin="round">
      <g fill="currentColor" stroke="var(--emblem-seam)" strokeWidth=".9">{parts[type].map(path => <path key={path} d={path} />)}</g>
      {carving[type] && <path d={carving[type]} fill="none" stroke="var(--emblem-seam)" strokeWidth="1.6" />}
      {type === 'n' && <circle cx="17.2" cy="16" r="1.3" fill="var(--emblem-seam)" />}
    </svg>
  }
  const finish = small ? mini[color] : finishes[theme][color]
  const shaded = !small && theme !== 'flat'
  const fill = shaded ? `url(#${id})` : finish.stops[0]
  return <svg viewBox="0 0 45 45" aria-hidden="true" className={small ? 'mini-piece' : 'piece-svg'} strokeLinecap="round" strokeLinejoin="round">
    {shaded && <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="10" y1="8" x2="35" y2={theme === 'neo' ? 14 : 24}>
      <stop stopColor={finish.stops[0]} />
      <stop offset={theme === 'neo' ? '.62' : '.48'} stopColor={finish.stops[1]} />
      <stop offset={theme === 'neo' ? '.68' : '1'} stopColor={finish.stops[2]} />
    </linearGradient>}
    {!small && <ellipse cx="22.5" cy="41" rx="14" ry="2.3" fill="#05060a" opacity=".26" />}
    <g fill={finish.outline} stroke={finish.outline} strokeWidth={finish.weight}>{parts[type].map(path => <path key={path} d={path} />)}</g>
    <g fill={fill} stroke={finish.seam || fill} strokeWidth={finish.seamWidth}>{parts[type].map(path => <path key={path} d={path} />)}</g>
    {!small && <>
      {carving[type] && <path d={carving[type]} fill="none" stroke={finish.carve} strokeWidth={theme === 'neo' ? 1.7 : 1.3} />}
      {type === 'n' && <circle cx="17.2" cy="16" r={theme === 'neo' ? 1.5 : 1.25} fill={finish.carve} />}
      {finish.shine !== 'none' && <path d={shine[type]} fill="none" stroke={finish.shine} strokeWidth="1.1" opacity=".75" />}
    </>}
  </svg>
})
