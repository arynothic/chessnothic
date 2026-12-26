'use client'
import { useEffect, useMemo, useState } from 'react'
import { Bot, Check, Copy, Download, ScanLine, Search, Trash2, Users } from 'lucide-react'
import {
  filterGames, libraryLimit, libraryStats, openLibraryGame, outcomeOf, useLibrary, type LibraryFilter, type LibraryGame, type Outcome,
} from '@/store/library'
import styles from './GameLibrary.module.css'

const filters: [LibraryFilter, string][] = [['all', 'All'], ['win', 'Wins'], ['loss', 'Losses'], ['draw', 'Draws'], ['bot', 'Vs bot'], ['local', 'Pass & play']]
const outcomes: [Outcome, string, string][] = [['win', 'Win', 'Wins'], ['draw', 'Draw', 'Draws'], ['loss', 'Loss', 'Losses']]
const pageSize = 30
const day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

export function GameLibrary({ onOpen, onPlay }: {
  /** Called after a game is loaded on the main board, so the app can switch views. */
  onOpen?: (game: LibraryGame) => void
  /** Adds a button to the empty state. */
  onPlay?: () => void
}) {
  const { games, remove, clear } = useLibrary()
  const [filter, setFilter] = useState<LibraryFilter>('all')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(pageSize)
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  useEffect(() => { void useLibrary.persist.rehydrate() }, [])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 2500)
    return () => window.clearTimeout(timer)
  }, [notice])
  const stats = useMemo(() => libraryStats(games), [games])
  const matches = useMemo(() => filterGames(games, filter, query), [games, filter, query])

  function open(game: LibraryGame) {
    try { openLibraryGame(game) } catch { setNotice({ id: game.id, text: 'This game could not be opened.' }); return }
    onOpen?.(game)
  }
  async function copy(game: LibraryGame) {
    try { await navigator.clipboard.writeText(game.pgn); setNotice({ id: game.id, text: 'PGN copied' }) }
    catch { setNotice({ id: game.id, text: 'Copying is blocked. Download the PGN instead.' }) }
  }
  function download(game: LibraryGame) {
    const url = URL.createObjectURL(new Blob([game.pgn], { type: 'application/x-chess-pgn' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${game.white}-vs-${game.black}-${game.date.slice(0, 10)}.pgn`.replace(/[^\w.-]+/g, '-')
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <section className={styles.library} aria-label="Game history">
    <header className={styles.heading}><h2>Game history</h2><p>Saved in this browser. The latest {libraryLimit} games are kept.</p></header>

    <div className={styles.stats}>
      <div><small>Games</small><strong>{stats.games}</strong></div>
      <div className={styles.record}>
        <small>Against bots</small>
        <div className={styles.bar} aria-hidden="true">{outcomes.map(([key]) => stats[key] > 0 && <i key={key} data-outcome={key} style={{ flexGrow: stats[key] }} />)}</div>
        <ul>{outcomes.map(([key, one, many]) => <li key={key}><i data-outcome={key} aria-hidden="true" /><b>{stats[key]}</b> {stats[key] === 1 ? one : many}</li>)}</ul>
      </div>
      <div><small>Current streak</small><strong>{stats.streak ? stats.streak.length : '—'}</strong>{stats.streak && <span>{outcomes.find(([key]) => key === stats.streak?.outcome)?.[stats.streak.length === 1 ? 1 : 2]}</span>}</div>
    </div>

    {games.length > 0 && <div className={styles.tools}>
      <label className={styles.search}><Search size={15} aria-hidden="true" /><input type="search" value={query} placeholder="Search opponent or opening" aria-label="Search games" onChange={event => { setQuery(event.target.value); setLimit(pageSize) }} /></label>
      <div className={styles.filters} role="group" aria-label="Filter games">
        {filters.map(([key, label]) => <button type="button" key={key} aria-pressed={filter === key} onClick={() => { setFilter(key); setLimit(pageSize) }}>{label}</button>)}
      </div>
    </div>}

    {!games.length ? <div className={styles.empty}><h3>No games yet</h3><p>Finished games against bots and in pass and play appear here.</p>{onPlay && <button type="button" onClick={onPlay}>Play a game</button>}</div>
      : !matches.length ? <div className={styles.empty}><h3>No matching games</h3><button type="button" onClick={() => { setFilter('all'); setQuery('') }}>Clear filters</button></div>
        : <ul className={styles.games}>{matches.slice(0, limit).map(game => {
          const outcome = outcomeOf(game)
          const label = outcome ? outcomes.find(([key]) => key === outcome)?.[1] : game.result === '1-0' ? 'White won' : 'Black won'
          const title = `${game.white} vs ${game.black}`
          return <li key={game.id}>
            <span className={styles.mode} title={game.mode === 'bot' ? 'Against a bot' : 'Pass and play'}>{game.mode === 'bot' ? <Bot size={17} aria-hidden="true" /> : <Users size={17} aria-hidden="true" />}</span>
            <div className={styles.summary}>
              <div className={styles.players}><b>{title}</b>{game.bot && <small>{game.bot.rating}</small>}<span className={styles.badge} data-outcome={outcome ?? 'none'}>{label}</span></div>
              <p className={styles.opening} title={game.opening?.name}>{game.opening ? <><b>{game.opening.eco}</b> {game.opening.name}</> : 'Unnamed opening'}</p>
              <p className={styles.details}>
                <time dateTime={game.date}>{day.format(new Date(game.date))}</time><span>{game.termination}</span><span>{game.moves} {game.moves === 1 ? 'move' : 'moves'}</span><span>{game.timeControl}</span>
                {game.accuracy && <span>Accuracy {game.accuracy.w ?? '—'} / {game.accuracy.b ?? '—'}</span>}
              </p>
            </div>
            <div className={styles.actions}>
              {confirming === game.id ? <>
                <button type="button" className={styles.danger} autoFocus onClick={() => { remove(game.id); setConfirming(null) }}>Delete game</button>
                <button type="button" onClick={() => setConfirming(null)}>Keep</button>
              </> : <>
                <button type="button" onClick={() => open(game)} aria-label={`Review ${title}`}><ScanLine size={15} />Review</button>
                <button type="button" className={styles.icon} onClick={() => void copy(game)} aria-label={`Copy PGN of ${title}`} title="Copy PGN">{notice?.id === game.id && notice.text === 'PGN copied' ? <Check size={15} /> : <Copy size={15} />}</button>
                <button type="button" className={styles.icon} onClick={() => download(game)} aria-label={`Download PGN of ${title}`} title="Download PGN"><Download size={15} /></button>
                <button type="button" className={styles.icon} onClick={() => setConfirming(game.id)} aria-label={`Delete ${title}`} title="Delete"><Trash2 size={15} /></button>
              </>}
            </div>
          </li>
        })}</ul>}
    <p className={styles.notice} role="status">{notice?.text}</p>
    {matches.length > limit && <button type="button" className={styles.more} onClick={() => setLimit(limit + pageSize)}>Show more games</button>}
    {games.length > 0 && <button type="button" className={styles.clear} onClick={() => { if (window.confirm(`Delete all ${games.length} saved games? This cannot be undone.`)) clear() }}>Delete all games</button>}
  </section>
}
