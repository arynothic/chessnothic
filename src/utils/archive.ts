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
export function isArchivedGame(record: unknown): record is ArchivedGame {
  if (!record || typeof record !== 'object') return false
  const { id, mode, finishedAt, pgn } = record as Partial<ArchivedGame>
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
    && (mode === 'bot' || mode === 'local')
    && typeof finishedAt === 'string' && finishedAt.length === 24 && Number.isFinite(Date.parse(finishedAt))
    && typeof pgn === 'string' && pgn.length > 0 && pgn.length < archiveLimit
}
