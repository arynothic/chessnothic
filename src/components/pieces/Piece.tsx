import type { Color, PieceSymbol } from 'chess.js'
import { useId } from 'react'

export const pieceThemes = { classic: 'Modern Classic', flat: 'Minimal Flat' }
export type PieceTheme = keyof typeof pieceThemes

const silhouettes: Record<PieceSymbol, string> = {
  p: 'M17 16.5a5.5 5.5 0 1 1 11 0c0 2-1 3.8-2.6 4.8 0 4.7 2.6 8.3 6 11.7v4H13.6v-4c3.4-3.4 6-7 6-11.7a5.6 5.6 0 0 1-2.6-4.8Z',
  n: 'M13 36.5v-4c.8-5 5.7-8.4 12.4-12.2l-2.3-2.5-7.6 3.6-3.1 4.1-5.3-3.2 1.7-4.7 8.8-8.3 1-4.1 5 3 4.4-1c6.1 4.5 9.3 10.9 8.8 25.3v4Z',
  b: 'M13 36.5v-4c2.4-1 4.4-3.3 5.7-6.2-3.3-1.7-4.6-4.1-4.5-7 .1-4.6 4.7-8.4 8.3-11.6 3.6 3.2 8.2 7 8.3 11.6.1 2.9-1.2 5.3-4.5 7 1.3 2.9 3.3 5.2 5.7 6.2v4Z',
  r: 'M11 36.5v-4.3l4.7-4.3V17l-4.1-4.1V7.8h6.1v4h3v-4h3.6v4h3v-4h6.1v5.1L29.3 17v10.9l4.7 4.3v4.3Z',
  q: 'M13 36.5v-4.1l2.2-4.3L10 13.2l8.4 7.1 4.1-10.8 4.1 10.8 8.4-7.1-5.2 14.9 2.2 4.3v4.1Z',
  k: 'M12.5 36.5v-4l3-4.9c-5.8-4.3-8.3-9.9-4.2-13.1 3.6-2.8 8-.7 11.2 3.2 3.2-3.9 7.6-6 11.2-3.2 4.1 3.2 1.6 8.8-4.2 13.1l3 4.9v4Z',
}
const details: Record<PieceSymbol, string> = {
  p: 'M18.8 22h7.4M14.8 32.6h15.4',
  n: 'M17 31c3-4 9.1-6.9 12.2-8.9M13.9 32.7h21M18 13.5l1.8-.8M9.8 20.5l1.6.8',
  b: 'm24 12.2-4.4 7.1m-.9 7h7.6M14 32.5h17',
  r: 'M15.7 17h13.6M15.7 27.9h13.6M11.8 32.2h21.4',
  q: 'M15.2 28.1h14.6M13 32.4h19',
  k: 'M15.5 27.6h14M13 32.5h19M22.5 18v8.8',
}

export function Piece({ type, color, theme = 'classic', mini = false }: {
  type: PieceSymbol; color: Color; theme?: PieceTheme; mini?: boolean
}) {
  const id = useId()
  const light = color === 'w'
  const stroke = mini ? '#282824' : light ? '#332e25' : '#131512'
  const fill = mini ? (light ? '#e3d8be' : '#92978b') : theme === 'classic' ? `url(#${id})` : light ? '#f7edda' : '#383c37'
  return <svg viewBox="0 0 45 45" aria-hidden="true" className={mini ? 'mini-piece' : 'piece-svg'} fill={fill} stroke={stroke} strokeWidth={mini ? 1 : 1.65} strokeLinecap="round" strokeLinejoin="round">
    {!mini && theme === 'classic' && <defs><linearGradient id={id} x1="0" y1="0" x2=".75" y2="1" gradientUnits="objectBoundingBox"><stop stopColor={light ? '#fff9e9' : '#5b6158'} /><stop offset="1" stopColor={light ? '#e3d4b7' : '#252924'} /></linearGradient></defs>}
    {type === 'k' && <path d="M20.9 4h3.2v3.3h3.2v3h-3.2v7h-3.2v-7h-3.2v-3h3.2Z" />}
    <path d={silhouettes[type]} />
    {type === 'b' && <circle cx="22.5" cy="7" r="2.3" />}
    {type === 'q' && <><circle cx="9.8" cy="12.2" r="2.35" /><circle cx="22.5" cy="8.2" r="2.35" /><circle cx="35.2" cy="12.2" r="2.35" /></>}
    <path d="M12.6 36.2h19.8c1.7 0 2.8 1.4 2.8 2.9v1H9.8v-1c0-1.5 1.1-2.9 2.8-2.9Z" />
    {!mini && <path d={details[type]} fill="none" stroke={light ? '#9a896a' : '#838b7d'} strokeWidth={theme === 'flat' ? 1 : 1.2} />}
  </svg>
}
