'use client'

export function Square({ name, label, light, classes, rank, file, hint, over, onPress }: {
  name: string; label: string; light: boolean; classes: string; rank?: string; file?: string
  hint?: 'move' | 'capture'; over?: boolean; onPress: () => void
}) {
  return <button type="button" data-square={name} className={`board-square ${light ? 'light' : 'dark'} ${classes}`}
    aria-label={hint ? `${label}, legal ${hint}` : label}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPress() }
    }}>
    {rank && <span aria-hidden="true" className="rank-label">{rank}</span>}
    {file && <span aria-hidden="true" className="file-label">{file}</span>}
    {hint && <span aria-hidden="true" className={`hint-${hint}`} />}
    {over && <span aria-hidden="true" className="drop-ring" />}
  </button>
}
