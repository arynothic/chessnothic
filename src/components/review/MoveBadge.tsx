import type { Classification } from './review'
import styles from './ReviewPanel.module.css'

const text = (value: string, size = 13) => <text x="12" y="12.4" textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight="850" letterSpacing="-.6" fill="currentColor">{value}</text>
const stroke = (d: string) => <path d={d} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

export const badges: Record<Classification, { label: string; symbol: string; color: string; icon: React.ReactNode }> = {
  brilliant: { label: 'Brilliant', symbol: '!!', color: '#2bc4b0', icon: text('!!') },
  great: { label: 'Great', symbol: '!', color: '#7aa5e8', icon: text('!') },
  best: { label: 'Best', symbol: '★', color: '#8cc152', icon: <path d="m12 5.4 2 4.3 4.7.6-3.4 3.2.9 4.7-4.2-2.3-4.2 2.3.9-4.7-3.4-3.2 4.7-.6Z" fill="currentColor" /> },
  excellent: { label: 'Excellent', symbol: '✓', color: '#8cc152', icon: stroke('m7.4 12.4 3.1 3.1 6.2-6.6') },
  good: { label: 'Good', symbol: '•', color: '#a3b98a', icon: <circle cx="12" cy="12" r="3.6" fill="currentColor" /> },
  book: { label: 'Book', symbol: '≡', color: '#d0a57c', icon: <path d="M6.2 7.6c2-.8 4-.6 5.2.5v9c-1.2-1-3.2-1.2-5.2-.5Zm11.6 0c-2-.8-4-.6-5.2.5v9c1.2-1 3.2-1.2 5.2-.5Z" fill="currentColor" /> },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', color: '#f2c94c', icon: text('?!', 12) },
  mistake: { label: 'Mistake', symbol: '?', color: '#f0984a', icon: text('?') },
  miss: { label: 'Miss', symbol: '×', color: '#d978c9', icon: stroke('m8.3 8.3 7.4 7.4m0-7.4-7.4 7.4') },
  blunder: { label: 'Blunder', symbol: '??', color: '#ee5548', icon: text('??', 12) },
}

export function MoveBadge({ classification, size = 20, showLabel = false, decorative = false }: {
  classification: Classification
  size?: number
  showLabel?: boolean
  /** Set when nearby text already names the classification. */
  decorative?: boolean
}) {
  const { label, icon, color } = badges[classification]
  const hidden = decorative || showLabel
  return <span className={styles.badge} title={label}>
    <svg viewBox="0 0 24 24" width={size} height={size} role={hidden ? undefined : 'img'} aria-label={hidden ? undefined : label} aria-hidden={hidden || undefined}>
      <circle cx="12" cy="12" r="11.5" fill={color} />
      <g className={styles.badgeInk}>{icon}</g>
    </svg>
    {showLabel && <span>{label}</span>}
  </span>
}
