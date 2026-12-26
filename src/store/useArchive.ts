'use client'
import { useEffect, useRef, useState } from 'react'
import {
  archivePayload, browserStore, discardGame, finishedPgn, isArchivedGame, pendingGames, retryDelay, retryLimit, storeGame, uploadOutcome,
  type ArchivedGame, type UploadOutcome,
} from '@/utils/archive'
import { useGame } from './game'

type Status = 'idle' | 'saving' | 'saved' | 'pending' | 'failed'
interface Active { session: number; record: ArchivedGame; stored: boolean; uploaded: boolean }
const uploads = new Map<string, Promise<UploadOutcome>>()
/** Games the server refused. They stay in storage but are not sent again until the page reloads. */
const refused = new Set<string>()

function send(record: ArchivedGame) {
  const existing = uploads.get(record.id)
  if (existing) return existing
  const attempt = (async (): Promise<UploadOutcome> => {
    if (!isArchivedGame(record)) return { kind: 'rejected' }
    try {
      const response = await fetch('/api/games', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: archivePayload(record),
        signal: AbortSignal.timeout(12000),
      })
      return uploadOutcome(response.status, response.headers.get('Retry-After'))
    } catch { return { kind: 'retry' } }
  })().then(outcome => {
    if (outcome.kind === 'saved') discardGame(browserStore(), record.id)
    if (outcome.kind === 'rejected') refused.add(record.id)
    return outcome
  }).finally(() => uploads.delete(record.id))
  uploads.set(record.id, attempt)
  return attempt
}

export function useArchive() {
  const { result, setup, history, session, human, game } = useGame()
  const current = useRef<Active | null>(null)
  const schedule = useRef<(after?: number) => void>(() => undefined)
  const [status, setStatus] = useState<{ session: number; status: Status }>({ session: -1, status: 'idle' })

  async function flushActive(): Promise<UploadOutcome | null> {
    const active = current.current
    if (!active) return null
    setStatus({ session: active.session, status: 'saving' })
    const outcome = await send(active.record)
    active.uploaded = outcome.kind === 'saved'
    if (current.current === active) {
      setStatus({ session: active.session, status: active.uploaded ? 'saved' : active.stored && outcome.kind !== 'rejected' ? 'pending' : 'failed' })
    }
    if (outcome.kind === 'retry') schedule.current(outcome.after)
    return outcome
  }

  useEffect(() => {
    let timer: number | undefined
    let attempts = 0
    let flushing = false
    let stopped = false
    async function flush() {
      window.clearTimeout(timer)
      timer = undefined
      if (flushing || stopped) return
      flushing = true
      let after: number | undefined
      let again = false
      const active = current.current
      const stored = pendingGames(browserStore())
      // A game that could not be stored exists only in memory, so it goes first.
      const waiting = active && !active.uploaded && !stored.some(({ id }) => id === active.record.id) ? [active.record, ...stored] : stored
      for (const record of waiting) {
        if (stopped) break
        if (refused.has(record.id)) continue
        const outcome = current.current?.record.id === record.id ? await flushActive() : await send(record)
        if (outcome?.kind === 'retry') { again = true; after = outcome.after }
        // The next game would meet the same outage.
        if (outcome?.kind === 'retry' || outcome?.kind === 'unavailable') break
        attempts = 0
      }
      flushing = false
      if (again) schedule.current(after)
    }
    schedule.current = after => {
      if (stopped || timer !== undefined || attempts >= retryLimit) return
      timer = window.setTimeout(() => void flush(), retryDelay(attempts++, after))
    }
    const reconnect = () => { attempts = 0; void flush() }
    void flush()
    window.addEventListener('online', reconnect)
    return () => {
      stopped = true
      window.clearTimeout(timer)
      window.removeEventListener('online', reconnect)
    }
  }, [])

  useEffect(() => {
    if (!result || setup.mode === 'analysis' || !history.length) { current.current = null; return }
    if (current.current?.session === session) return
    const name = (color: 'w' | 'b') => setup.mode === 'bot' ? (color === human ? 'Player' : setup.bot.name) : color === 'w' ? 'White player' : 'Black player'
    const timeControl = setup.preset.base ? `${setup.preset.base}+${setup.preset.bonus}` : '-'
    const record: ArchivedGame = {
      id: crypto.randomUUID(), mode: setup.mode, finishedAt: new Date().toISOString(),
      pgn: finishedPgn(game, result, { white: name('w'), black: name('b') }, timeControl),
    }
    current.current = { session, record, stored: storeGame(browserStore(), record), uploaded: false }
    void flushActive()
  }, [game, history, human, result, session, setup])
  return { status: status.session === session ? status.status : 'idle', retry: async () => { await flushActive() } }
}
