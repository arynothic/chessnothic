import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { archiveLimit, archivePayload, archivePrefix, discardGame, isArchivedGame, pendingGames, retryDelay, storeGame, uploadOutcome, type ArchivedGame } from '@/utils/archive'
import { POST } from './route'

test('validates a completed game and retains its R2 object key on retry', async () => {
  const settings = {
    R2_ACCOUNT_ID: 'test-account',
    R2_ACCESS_KEY_ID: 'test-key',
    R2_SECRET_ACCESS_KEY: 'test-secret',
    R2_BUCKET: 'test-games',
  }
  const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]))
  Object.assign(process.env, settings)
  const write = spyOn(Bun.S3Client.prototype, 'write').mockResolvedValue(1)
  const id = 'ec71d0aa-32da-42df-902c-84edb286d831'
  const pgn = '[Result "1-0"]\n\n1. e4 1-0'
  function request(gamePgn: string) {
    return new Request('http://localhost/api/games', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, pgn: gamePgn, mode: 'local', finishedAt: '2026-12-17T00:00:00.000Z' }),
    })
  }
  try {
    expect((await POST(request('1. e4 *'))).status).toBe(400)
    expect(write).not.toHaveBeenCalled()
    expect((await POST(request(pgn))).status).toBe(201)
    expect((await POST(request(pgn))).status).toBe(201)
    expect(write.mock.calls).toEqual([
      [`games/${id}.pgn`, pgn, { type: 'application/x-chess-pgn' }],
      [`games/${id}.pgn`, pgn, { type: 'application/x-chess-pgn' }],
    ])
  } finally {
    write.mockRestore()
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})

const record: ArchivedGame = {
  id: 'ec71d0aa-32da-42df-902c-84edb286d831', mode: 'local', finishedAt: '2026-12-17T00:00:00.000Z', pgn: '[Result "1-0"]\n\n1. e4 1-0',
}
const settings = { R2_ACCOUNT_ID: 'test-account', R2_ACCESS_KEY_ID: 'test-key', R2_SECRET_ACCESS_KEY: 'test-secret', R2_BUCKET: 'test-games' }

describe('POST /api/games', () => {
  const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]))
  let write: ReturnType<typeof spyOn<Bun.S3Client, 'write'>>
  beforeEach(() => {
    Object.assign(process.env, settings)
    write = spyOn(Bun.S3Client.prototype, 'write').mockResolvedValue(1)
  })
  afterEach(() => {
    write.mockRestore()
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  const post = (body: BodyInit | null, headers: Record<string, string> = {}) => POST(new Request('http://localhost/api/games', {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body,
  }))
  const send = (changes: Record<string, unknown>) => post(JSON.stringify({ ...record, ...changes }))

  test('rejects malformed requests before writing anything', async () => {
    expect((await post(JSON.stringify(record), { 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    expect((await post(JSON.stringify(record), { 'content-type': 'text/plain' })).status).toBe(415)
    expect((await post(null)).status).toBe(400)
    expect((await post('{')).status).toBe(400)
    expect((await post('null')).status).toBe(400)
    expect((await post(new Uint8Array([0x7b, 0xff, 0x7d]))).status).toBe(400)
    for (const changes of [{ id: '../../games' }, { mode: 'analysis' }, { finishedAt: '2026-02-31T00:00:00.000Z' }, { pgn: '' }, { pgn: record.pgn + '\u0000' }]) {
      expect((await send(changes)).status).toBe(400)
    }
    expect(write).not.toHaveBeenCalled()
  })
  test('rejects a result that contradicts the final position', async () => {
    expect((await send({ pgn: '1. f3 e5 2. g4 Qh4# 1-0' })).status).toBe(400)
    expect((await send({ pgn: '1. f3 e5 2. g4 Qh4# 0-1' })).status).toBe(201)
    expect(write).toHaveBeenCalledTimes(1)
  })
  test('limits the body by declared and actual size', async () => {
    expect((await post('{}', { 'content-length': String(archiveLimit + 1) })).status).toBe(413)
    expect((await post(' '.repeat(archiveLimit + 1))).status).toBe(413)
    expect(write).not.toHaveBeenCalled()
  })
  test('accepts a charset and reports storage failures as retryable', async () => {
    expect((await post(archivePayload(record), { 'content-type': 'Application/JSON; charset=utf-8' })).status).toBe(201)
    write.mockRejectedValueOnce(new Error('offline'))
    const failure = await post(archivePayload(record))
    expect(failure.status).toBe(502)
    expect(uploadOutcome(failure.status, failure.headers.get('Retry-After'))).toEqual({ kind: 'retry', after: 5000 })
    expect((await post(archivePayload(record))).status).toBe(201)
    expect(new Set(write.mock.calls.map(([key]) => key)).size).toBe(1)
    delete process.env.R2_BUCKET
    expect((await post(archivePayload(record))).status).toBe(503)
  })
})

describe('archive delivery', () => {
  function storage(capacity = Infinity) {
    const entries = new Map<string, string>()
    return {
      entries,
      get length() { return entries.size },
      key: (index: number) => [...entries.keys()][index] ?? null,
      getItem: (key: string) => entries.get(key) ?? null,
      removeItem: (key: string) => { entries.delete(key) },
      setItem: (key: string, value: string) => {
        if (!entries.has(key) && entries.size >= capacity) throw new DOMException('Full', 'QuotaExceededError')
        entries.set(key, value)
      },
    }
  }
  test('separates permanent failures from ones worth retrying', () => {
    expect([200, 201].map(status => uploadOutcome(status).kind)).toEqual(['saved', 'saved'])
    expect([400, 403, 413, 415].map(status => uploadOutcome(status).kind)).toEqual(Array(4).fill('rejected'))
    expect([408, 429, 500, 502].map(status => uploadOutcome(status).kind)).toEqual(Array(4).fill('retry'))
    expect(uploadOutcome(503).kind).toBe('unavailable')
    expect(uploadOutcome(429, 'soon')).toEqual({ kind: 'retry', after: undefined })
  })
  test('backs off exponentially with jitter, a cap, and the server’s own delay', () => {
    expect([0, 1, 2].map(attempt => retryDelay(attempt, 0, () => 1))).toEqual([2000, 4000, 8000])
    expect(retryDelay(0, 0, () => 0)).toBe(1000)
    expect(retryDelay(50, 0, () => 1)).toBe(300000)
    expect(retryDelay(0, 9000, () => 0)).toBe(9000)
  })
  test('measures the encoded payload, not the PGN alone', () => {
    const pad = (count: number, text: string) => ({ ...record, pgn: `{${text.repeat(count)}} ${record.pgn}` })
    expect(isArchivedGame(pad(1000, 'é'))).toBe(true)
    expect(isArchivedGame(pad(40000, 'é'))).toBe(false)
    expect(isArchivedGame(pad(40000, '\n'))).toBe(false)
  })
  test('stores pending games oldest first and skips unreadable entries', () => {
    const store = storage()
    const older = { ...record, id: 'ac71d0aa-32da-42df-902c-84edb286d831', finishedAt: '2026-12-01T00:00:00.000Z' }
    expect(storeGame(store, record)).toBe(true)
    expect(storeGame(store, older)).toBe(true)
    store.entries.set(archivePrefix + 'broken', '{')
    store.entries.set('unrelated', 'kept')
    expect(pendingGames(store)).toEqual([older, record])
    discardGame(store, older.id)
    expect(pendingGames(store)).toEqual([record])
  })
  test('clears only broken entries when storage is full and never a waiting game', () => {
    const store = storage(2)
    store.entries.set(archivePrefix + 'broken', '{')
    store.entries.set('unrelated', 'kept')
    expect(storeGame(store, record)).toBe(true)
    expect([...store.entries.keys()]).toEqual(['unrelated', archivePrefix + record.id])
    expect(storeGame(store, { ...record, id: 'ac71d0aa-32da-42df-902c-84edb286d831' })).toBe(false)
    expect(pendingGames(store)).toEqual([record])
    expect(storeGame(null, record)).toBe(false)
    expect(pendingGames(null)).toEqual([])
  })
})
