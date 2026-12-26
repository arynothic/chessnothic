'use client'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Flag, Handshake, ListOrdered, Undo2, X } from 'lucide-react'
import { canOfferDraw, drawClaim, takebackPly, useGame, type Variation } from '@/store/game'
import { usePreferences } from '@/store/preferences'
import { announceMove } from '@/utils/announce'
import { detectOpening, gamePhases } from '@/utils/chess'
import styles from './MoveListExtras.module.css'

const side = (color: 'w' | 'b') => color === 'w' ? 'White' : 'Black'

/** Speaks each move as it is played. Stepping through the game stays silent. */
function MoveAnnouncer() {
  const [spoken, setSpoken] = useState<{ count: number; text: string }[]>([])
  useEffect(() => useGame.subscribe((state, previous) => {
    const { played } = state
    if (!played || played === previous.played) return
    // A bot reply and a premove can land together, so recent moves stay in the region.
    setSpoken(recent => [...recent, { count: played.count, text: announceMove(played.move) }].slice(-3))
  }), [])
  return <div className={styles.spoken} role="log" aria-live="polite" aria-relevant="additions" aria-label="Moves played">
    {spoken.map(({ count, text }) => <p key={count}>{text}</p>)}
  </div>
}

function GameActions() {
  const game = useGame()
  const confirmResign = usePreferences(state => state.confirmResign)
  const [confirming, setConfirming] = useState<number | null>(null)
  const { setup, history, result, drawOffer, session } = game
  const claim = drawClaim(game)
  const asking = confirming === session
  const analysis = setup.mode === 'analysis'
  if (analysis ? !history.length : result || !history.length) return null
  const offered = drawOffer?.status === 'pending' ? drawOffer : null
  const takeback = <button className="secondary-button" disabled={takebackPly(game) === null} onClick={() => game.takeback()}><Undo2 size={15} /> {analysis ? 'Undo move' : 'Takeback'}</button>
  if (analysis) return <div className={styles.actions}>{takeback}</div>
  return <>
    {offered && <div className={styles.offer} role="group" aria-label="Draw offer">
      <p role="status">{side(offered.by)} offers a draw.</p>
      <div className={styles.actions}><button className="secondary-button" onClick={() => game.acceptDraw()}>Accept draw</button><button className="secondary-button" onClick={() => game.declineDraw()}>Decline</button></div>
    </div>}
    <div className={styles.actions} role="group" aria-label="Game actions" onKeyDown={event => { if (event.key === 'Escape') setConfirming(null) }}>
      {!asking && <>
        {takeback}
        {claim
          ? <button className={`secondary-button ${styles.claim}`} title={claim.title} onClick={() => game.claimDraw()}><Handshake size={15} /> Claim draw</button>
          : <button className="secondary-button" disabled={!canOfferDraw(game)} onClick={() => game.offerDraw()}><Handshake size={15} /> Offer draw</button>}
      </>}
      {asking && <button className="secondary-button" onClick={() => setConfirming(null)}><X size={15} /> Keep playing</button>}
      <button key="resign" className={`secondary-button resign-button ${asking ? styles.confirm : ''}`} onClick={event => {
        if (confirmResign && !asking) setConfirming(session)
        // The second click of a double-click must not confirm.
        else if (!asking || event.detail < 2) { setConfirming(null); game.end('Resignation') }
      }}><Flag size={15} /> {asking ? 'Confirm resign' : 'Resign'}</button>
    </div>
    <p className={styles.note} role="status">{claim ? `${claim.title}: you can claim a draw.` : drawOffer?.status === 'declined' ? `${setup.mode === 'bot' ? setup.bot.name : side(drawOffer.by === 'w' ? 'b' : 'w')} declined the draw.` : ''}</p>
  </>
}

export function MoveList() {
  const { start, history, cursor, seek, variations, activeLine, loadVariation, returnToMainline } = useGame()
  const opening = detectOpening(start, history, cursor)
  const phases = useMemo(() => gamePhases(start, history), [start, history])
  const active = useRef<HTMLButtonElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = scroll.current
    if (!container) return
    const row = active.current
    if (!row) { container.scrollTop = 0; return }
    const clip = container.getBoundingClientRect()
    const item = row.getBoundingClientRect()
    const header = container.querySelector('thead')?.getBoundingClientRect().height ?? 0
    if (item.bottom > clip.bottom) container.scrollTop += item.bottom - clip.bottom
    else if (item.top < clip.top + header) container.scrollTop += item.top - clip.top - header
  }, [cursor, history])
  const fields = start.split(' ')
  const first = Number(fields[5])
  const offset = fields[1] === 'b' ? 1 : 0
  const numbered = (ply: number) => `${first + Math.floor((ply + offset) / 2)}${(ply + offset) % 2 ? '…' : '.'}`
  function chips(parents: number[]) {
    const lines = parents.flatMap(parent => {
      // Lines that share a first move are reached through the first of them.
      const seen = new Set<string>()
      return (variations[parent] ?? []).filter(({ moves }) => !seen.has(moves[0].lan) && seen.add(moves[0].lan))
    })
    if (!lines.length) return null
    const label = ({ parent, moves }: Variation) => `${numbered(parent)} ${moves.slice(0, 3).map(move => move.san).join(' ')}${moves.length > 3 ? ' …' : ''}`
    return <tr className={styles.branches}><td colSpan={3}><div className={styles.chips}>{lines.map(line =>
      <button key={line.id} className={`${styles.chip} ${line.main ? styles.main : ''}`} aria-label={`${line.main ? 'Mainline' : 'Variation'} ${label(line)}`} onClick={() => loadVariation(line.id)}>{line.main && 'Main '}{label(line)}</button>)}
    </div></td></tr>
  }
  const rows = Math.ceil((history.length + offset) / 2)
  return <div className="panel-body moves-body">
    <div className="panel-heading"><h2>Move history</h2><p>{history.length ? `${cursor} of ${history.length} plies` : 'Moves appear here as you play.'}</p></div>
    <div className="opening"><BookOpen size={17} /><span className={styles.opening}>{opening ? opening[2] : cursor ? 'Custom position' : 'Starting position'}</span>{opening && <small>{opening[1]}</small>}<span className={styles.phase} style={opening ? undefined : { marginLeft: 'auto' }}>{phases[cursor] ?? phases[0]}</span></div>
    {activeLine !== 0 && <div className={styles.side}><span>Viewing a side line</span><button onClick={() => returnToMainline()}>Return to mainline</button></div>}
    {history.length || variations[0] ? <div className="move-scroll" ref={scroll}><table><thead><tr><th scope="col">#</th><th scope="col">White</th><th scope="col">Black</th></tr></thead><tbody>
      {Array.from({ length: rows }, (_, row) => {
        const plies = [row * 2 - offset, row * 2 + 1 - offset].filter(ply => ply >= 0 && ply < history.length)
        const entered = plies.find(ply => phases[ply + 1] !== phases[ply])
        return <Fragment key={row}>
          {entered !== undefined && <tr className={styles.divider}><th scope="colgroup" colSpan={3}>{phases[entered + 1]}</th></tr>}
          <tr id={`move-${first + row}`}><th scope="row"><button className={styles.anchor} tabIndex={-1} title={`Go to move ${first + row}`} onClick={() => seek(plies[0] + 1)}>{first + row}.</button></th>
            {[0, 1].map(column => {
              const index = row * 2 + column - offset
              return <td key={column}>{history[index] && <button ref={index + 1 === cursor ? active : undefined} aria-current={index + 1 === cursor ? 'step' : undefined} onClick={() => seek(index + 1)}>{history[index].san}</button>}</td>
            })}
          </tr>
          {chips(plies)}
        </Fragment>
      })}
      {chips([history.length])}
    </tbody></table></div> : <div className="empty-moves"><ListOrdered size={28} /><span>No moves yet</span></div>}
    <GameActions />
    <MoveAnnouncer />
  </div>
}
