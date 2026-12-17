import { archiveLimit, isArchivedGame } from '@/utils/archive'
import { readGame } from '@/utils/chess'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return Response.json({ error: 'Use the Chessnothic workspace to archive games.' }, { status: 403 })
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return Response.json({ error: 'Expected JSON.' }, { status: 415 })
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    return Response.json({ error: 'Game storage is unconfigured.' }, { status: 503 })
  }
  const reader = request.body?.getReader()
  if (!reader) return Response.json({ error: 'Game payload is required.' }, { status: 400 })
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  let record: unknown
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > archiveLimit) {
        await reader.cancel()
        return Response.json({ error: 'Game payload is too large.' }, { status: 413 })
      }
      text += decoder.decode(value, { stream: true })
    }
    record = JSON.parse(text + decoder.decode())
    if (!isArchivedGame(record)) throw new Error('Invalid record')
    const game = readGame(record.pgn, 'PGN')
    if (!game.history().length || !['1-0', '0-1', '1/2-1/2'].includes(game.getHeaders().Result)) throw new Error('Expected a finished game')
  } catch {
    return Response.json({ error: 'A completed game with valid PGN is required.' }, { status: 400 })
  }

  try {
    const client = new Bun.S3Client({
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      bucket: R2_BUCKET, accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, region: 'auto',
    })
    const key = `games/${record.id.toLowerCase()}.pgn`
    await client.write(key, record.pgn, { type: 'application/x-chess-pgn' })
    return Response.json({ id: record.id }, { status: 201 })
  } catch {
    return Response.json({ error: 'Game storage is temporarily unavailable.' }, { status: 502 })
  }
}
