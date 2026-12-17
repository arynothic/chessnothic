'use client'
import { useEffect, useRef, useState } from 'react'
import { archivePrefix, finishedPgn, isArchivedGame, type ArchivedGame } from '@/utils/archive'
import { useGame } from './game'

type Status = 'idle' | 'saving' | 'saved' | 'pending' | 'failed'
const uploads = new Map<string, Promise<boolean>>()

function send(record: ArchivedGame) {
  const existing = uploads.get(record.id)
  if (existing) return existing
  const attempt = fetch('/api/games', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(record),
    signal: AbortSignal.timeout(12000),
  }).then(response => response.ok).catch(() => false).finally(() => uploads.delete(record.id))
  uploads.set(record.id, attempt)
  return attempt
}
function remove(id: string) {
  try { window.localStorage.removeItem(archivePrefix + id) } catch { /* Storage can be unavailable. */ }
}

export function useArchive() {
  const { result, setup, history, session, human, game } = useGame()
  const current = useRef<{ session: number; record: ArchivedGame; stored: boolean } | null>(null)
  const [status, setStatus] = useState<{ session: number; status: Status }>({ session: -1, status: 'idle' })

  async function flushActive() {
    const active = current.current
    if (!active) return
    setStatus({ session: active.session, status: 'saving' })
    const uploaded = await send(active.record)
    if (uploaded) remove(active.record.id)
    if (current.current === active) setStatus({ session: active.session, status: uploaded ? 'saved' : active.stored ? 'pending' : 'failed' })
  }

  useEffect(() => {
    const flush = () => {
      try {
        const keys = Object.keys(window.localStorage).filter(key => key.startsWith(archivePrefix))
        for (const key of keys) {
          const record: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null')
          if (isArchivedGame(record)) {
            if (current.current?.record.id === record.id) void flushActive()
            else void send(record).then(ok => { if (ok) remove(record.id) })
          }
        }
      } catch { /* The active game can still be exported manually. */ }
    }
    flush()
    window.addEventListener('online', flush)
    return () => window.removeEventListener('online', flush)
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
    const active = { session, record, stored: false }
    try {
      window.localStorage.setItem(archivePrefix + record.id, JSON.stringify(record))
      active.stored = true
    } catch { /* Upload can proceed even if local storage is unavailable. */ }
    current.current = active
    void flushActive()
  }, [game, history, human, result, session, setup])
  return { status: status.session === session ? status.status : 'idle', retry: flushActive }
}
