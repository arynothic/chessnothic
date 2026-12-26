import { archiveLimit, isArchivedGame, type ArchivedGame } from '@/utils/archive'
import { readGame, resultOf } from '@/utils/chess'

export const runtime = 'nodejs'

function fail(status: number, error: string, headers?: HeadersInit) {
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}
async function readBody(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let text = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return text + decoder.decode()
    size += value.byteLength
    if (size > archiveLimit) {
      await reader.cancel().catch(() => undefined)
      return null
    }
    text += decoder.decode(value, { stream: true })
  }
}
/** Accepts a finished game whose recorded result agrees with the final position. */
function readFinishedGame(text: string): ArchivedGame {
  const record: unknown = JSON.parse(text)
  if (!isArchivedGame(record)) throw new Error('Invalid record')
  const game = readGame(record.pgn, 'PGN')
  const { Result: result } = game.getHeaders()
  if (!game.history().length || !['1-0', '0-1', '1/2-1/2'].includes(result)) throw new Error('Expected a finished game')
  const outcome = resultOf(game)
  if (outcome?.title === 'Checkmate' && result !== (outcome.winner === 'w' ? '1-0' : '0-1')) throw new Error('Result contradicts checkmate')
  if ((outcome?.title === 'Stalemate' || outcome?.title === 'Insufficient material') && result !== '1/2-1/2') throw new Error('Result contradicts a drawn position')
  return record
}

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return fail(403, 'Use the Chessnothic workspace to archive games.')
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return fail(415, 'Expected JSON.')
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) return fail(503, 'Game storage is unconfigured.')
  if (Number(request.headers.get('content-length')) > archiveLimit) return fail(413, 'Game payload is too large.')

  let record: ArchivedGame
  try {
    const text = await readBody(request)
    if (text === null) return fail(413, 'Game payload is too large.')
    if (!text) return fail(400, 'Game payload is required.')
    record = readFinishedGame(text)
  } catch {
    return fail(400, 'A completed game with valid PGN is required.')
  }

  try {
    const client = new Bun.S3Client({
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      bucket: R2_BUCKET, accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, region: 'auto',
    })
    // The key depends only on the game id, so a retry replaces the same object.
    const key = `games/${record.id.toLowerCase()}.pgn`
    await client.write(key, record.pgn, { type: 'application/x-chess-pgn' })
    return Response.json({ id: record.id }, { status: 201 })
  } catch {
    return fail(502, 'Game storage is temporarily unavailable.', { 'Retry-After': '5' })
  }
}
