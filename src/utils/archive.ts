import type { Chess } from 'chess.js'
import type { Result } from './chess'

export interface ArchivedGame {
  id: string
  mode: 'bot' | 'local'
  finishedAt: string
  pgn: string
}
export const archivePrefix = 'chessnothic-game:'
export const archiveLimit = 64 * 1024
export const resultCode = (result: Result) => result.winner === 'w' ? '1-0' : result.winner === 'b' ? '0-1' : '1/2-1/2'

export function finishedPgn(game: Chess, result: Result, players: { white: string; black: string }, timeControl: string) {
  const headers = game.getHeaders()
  const additions = {
    Event: 'Chessnothic',
    White: players.white,
    Black: players.black,
    TimeControl: timeControl,
    Termination: result.title,
    Result: resultCode(result),
  }
  for (const [name, value] of Object.entries(additions)) game.setHeader(name, value)
  try { return game.pgn({ maxWidth: 80 }) }
  finally {
    for (const key of Object.keys(additions)) {
      if (headers[key] === undefined) game.removeHeader(key)
      else game.setHeader(key, headers[key])
    }
  }
}
const byteLength = (text: string) => new TextEncoder().encode(text).byteLength
/** The exact request body, limited to the fields the archive accepts. */
export const archivePayload = ({ id, mode, finishedAt, pgn }: ArchivedGame) => JSON.stringify({ id, mode, finishedAt, pgn })

export function isArchivedGame(record: unknown): record is ArchivedGame {
  if (!record || typeof record !== 'object') return false
  const { id, mode, finishedAt, pgn } = record as Partial<ArchivedGame>
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
    && (mode === 'bot' || mode === 'local')
    && typeof finishedAt === 'string' && finishedAt.length === 24 && Number.isFinite(Date.parse(finishedAt))
    && new Date(finishedAt).toISOString() === finishedAt
    && typeof pgn === 'string' && pgn.trim().length > 0 && pgn.length < archiveLimit
    && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(pgn)
    && byteLength(archivePayload({ id, mode, finishedAt, pgn })) <= archiveLimit
}

/** `rejected` will never succeed unchanged. `unavailable` waits for the server to be configured. */
export type UploadOutcome = { kind: 'saved' | 'rejected' | 'unavailable' } | { kind: 'retry'; after?: number }
export function uploadOutcome(status: number, retryAfter?: string | null): UploadOutcome {
  if (status >= 200 && status < 300) return { kind: 'saved' }
  if (status === 503) return { kind: 'unavailable' }
  if (status >= 400 && status < 500 && status !== 408 && status !== 425 && status !== 429) return { kind: 'rejected' }
  const seconds = Number(retryAfter)
  return { kind: 'retry', after: retryAfter && Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined }
}
export const retryLimit = 6
const slowestRetry = 5 * 60_000
/** Exponential backoff with jitter in milliseconds, never sooner than the server asked for. */
export function retryDelay(attempt: number, after = 0, random = Math.random) {
  const delay = Math.min(slowestRetry, 2000 * 2 ** Math.max(0, attempt)) * (.5 + random() / 2)
  return Math.min(slowestRetry, Math.max(delay, after))
}

type Store = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>
/** Touching `localStorage` throws when the browser blocks storage. */
export function browserStore(): Store | null {
  try { return typeof window === 'undefined' ? null : window.localStorage } catch { return null }
}
function readKeys(store: Store) {
  return Array.from({ length: store.length }, (_, index) => store.key(index)).filter(key => key?.startsWith(archivePrefix)) as string[]
}
function readRecord(store: Store, key: string): unknown {
  try { return JSON.parse(store.getItem(key) ?? 'null') } catch { return null }
}
/** Every game still waiting to upload, oldest first. Unreadable entries are skipped. */
export function pendingGames(store: Store | null): ArchivedGame[] {
  if (!store) return []
  try {
    return readKeys(store).map(key => readRecord(store, key)).filter(isArchivedGame)
      .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
  } catch { return [] }
}
/** Saves a game until it uploads. When storage is full, only unreadable entries are cleared to make room. */
export function storeGame(store: Store | null, record: ArchivedGame) {
  if (!store || !isArchivedGame(record)) return false
  const write = () => {
    try { store.setItem(archivePrefix + record.id, JSON.stringify(record)); return true } catch { return false }
  }
  if (write()) return true
  try {
    const broken = readKeys(store).filter(key => readRecord(store, key) === null)
    for (const key of broken) store.removeItem(key)
    return broken.length > 0 && write()
  } catch { return false }
}
export function discardGame(store: Store | null, id: string) {
  try { store?.removeItem(archivePrefix + id) } catch { /* A leftover copy only causes a repeat upload to the same key. */ }
}
