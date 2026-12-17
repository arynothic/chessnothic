import { expect, spyOn, test } from 'bun:test'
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
