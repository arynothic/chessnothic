'use client'
import { useEffect, useRef } from 'react'
import { BookOpen, Flag, ListOrdered } from 'lucide-react'
import { useGame } from '@/store/game'
import { detectOpening } from '@/utils/chess'

export function MoveList() {
  const { start, history, cursor, seek, end, setup, result } = useGame()
  const opening = detectOpening(start, history, cursor)
  const active = useRef<HTMLButtonElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = scroll.current
    const row = active.current
    if (!container || !row) return
    const clip = container.getBoundingClientRect()
    const item = row.getBoundingClientRect()
    const header = container.querySelector('thead')?.getBoundingClientRect().height ?? 0
    if (item.bottom > clip.bottom) container.scrollTop += item.bottom - clip.bottom
    else if (item.top < clip.top + header) container.scrollTop += item.top - clip.top - header
  }, [cursor])
  const fields = start.split(' ')
  const first = Number(fields[5])
  const offset = fields[1] === 'b' ? 1 : 0
  return <div className="panel-body moves-body">
    <div className="panel-heading"><h2>Move history</h2><p>{history.length ? `${cursor} of ${history.length} plies` : 'Moves appear here as you play.'}</p></div>
    <div className="opening"><BookOpen size={17} /><span>{opening ? opening[2] : cursor ? 'Custom position' : 'Starting position'}</span>{opening && <small>{opening[1]}</small>}</div>
    {history.length ? <div className="move-scroll" ref={scroll}><table><thead><tr><th scope="col">#</th><th scope="col">White</th><th scope="col">Black</th></tr></thead><tbody>
      {Array.from({ length: Math.ceil((history.length + offset) / 2) }, (_, row) => <tr key={row}><th scope="row">{first + row}.</th>
        {[0, 1].map(column => {
          const index = row * 2 + column - offset
          return <td key={column}>{history[index] && <button ref={index + 1 === cursor ? active : undefined} aria-current={index + 1 === cursor ? 'step' : undefined} onClick={() => seek(index + 1)}>{history[index].san}</button>}</td>
        })}
      </tr>)}
    </tbody></table></div> : <div className="empty-moves"><ListOrdered size={28} /><span>No moves yet</span></div>}
    {setup.mode !== 'analysis' && !result && history.length > 0 && <button className="secondary-button resign-button" onClick={() => end('Resignation')}><Flag size={15} /> Resign</button>}
  </div>
}
