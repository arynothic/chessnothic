import { expect, test } from 'bun:test'
import { Chess } from 'chess.js'
import { EngineClient, type EnginePort } from './client'
import type { EngineCancel, EngineMessage, EngineReply, EngineTask } from './protocol'
import { createScheduler } from './scheduler'

const fen = new Chess().fen()
const task = (change: Partial<EngineTask> = {}): EngineTask => ({ kind: 'eval', fen, moves: [], depth: 4, budget: 500, ...change })
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const never = () => { throw new Error('unexpected') }

function fake() {
  const workers: (EnginePort & { sent: (EngineMessage | EngineCancel)[]; stopped: boolean })[] = []
  const client = new EngineClient(() => {
    const worker = {
      sent: [] as (EngineMessage | EngineCancel)[], stopped: false, onmessage: null, onerror: null, onmessageerror: null,
      postMessage(message: EngineMessage) { worker.sent.push(message) },
      terminate() { worker.stopped = true },
    }
    workers.push(worker)
    return worker
  }, 30)
  const reply = (index: number, data: Partial<EngineReply> & { id: number }) =>
    workers[index].onmessage?.call(workers[index] as unknown as Worker, { data: { score: 0, move: null, ...data } } as MessageEvent)
  return { client, workers, reply }
}

test('client reuses one worker and only the latest request of a kind hears back', () => {
  const { client, workers, reply } = fake()
  const heard: string[] = []
  client.request(task(), () => heard.push('old'), never)
  const cancel = client.request(task(), () => heard.push('new'), never)
  client.request(task({ kind: 'play' }), () => heard.push('play'), never)
  expect(workers).toHaveLength(1)
  expect(workers[0].sent.map(message => 'cancel' in message ? -message.id : message.id)).toEqual([1, -1, 2, 3])
  reply(0, { id: 1 })
  reply(0, { id: 2, partial: true })
  reply(0, { id: 2, partial: true })
  reply(0, { id: 3 })
  cancel()
  reply(0, { id: 2 })
  expect(heard).toEqual(['new', 'new', 'play'])
  client.dispose()
  expect(workers[0].stopped).toBe(true)
})
test('client replaces a silent or crashed worker, retries once, then fails', async () => {
  const { client, workers, reply } = fake()
  let failures = 0, replies = 0
  client.request(task(), () => replies++, () => failures++)
  await wait(45)
  expect([workers.length, workers[0].stopped, failures]).toEqual([2, true, 0])
  workers[1].onerror?.call(workers[1] as unknown as Worker, {} as ErrorEvent)
  expect([workers[1].stopped, failures]).toEqual([true, 1])
  client.request(task(), () => replies++, () => failures++)
  reply(workers.length - 1, { id: 2 })
  expect([replies, failures]).toEqual([1, 1])
  client.dispose()
})
test('client reports failure when workers cannot be created', () => {
  let failures = 0
  new EngineClient(() => { throw new Error('blocked') }).request(task(), never, () => failures++)
  expect(failures).toBe(1)
})
test('scheduler puts bot moves first, drops superseded work and survives bad input', async () => {
  const replies: EngineReply[] = []
  const send = createScheduler(reply => replies.push(reply))
  for (let id = 1; id <= 5; id++) send({ id, task: task({ depth: 30, budget: 150, multiPv: 3 }) })
  send({ id: 6, task: task({ kind: 'review', moves: [{ from: 'e2', to: 'e4' }], depth: 3 }) })
  await wait(40)
  send({ id: 7, task: task({ kind: 'play', depth: 2 }) })
  send({ id: 8, task: task({ kind: 'review', moves: [{ from: 'e2', to: 'e5' }] }) })
  await wait(400)
  const finals = replies.filter(reply => !reply.partial)
  expect(finals.map(reply => reply.id)).toEqual([7, 5, 8])
  expect(finals[2].error).toContain('Illegal move')
  expect(replies.some(reply => reply.id < 5 || reply.id === 6)).toBe(false)
  expect(replies.filter(reply => reply.id === 5).length).toBeGreaterThan(3)
})
test('scheduler stops a cancelled search promptly', async () => {
  const replies: EngineReply[] = []
  const send = createScheduler(reply => replies.push(reply))
  send({ id: 1, task: task({ depth: 40, budget: 5000 }) })
  await wait(80)
  send({ id: 1, cancel: true })
  await wait(40)
  const count = replies.length
  await wait(120)
  expect(replies.length).toBe(count)
  expect(replies.every(reply => reply.partial)).toBe(true)
})
test('the real worker streams depths, plays from book and reviews a game', async () => {
  const client = new EngineClient(() => new Worker(new URL('./engine.worker.ts', import.meta.url)))
  const collect = (request: EngineTask) => new Promise<EngineReply[]>((resolve, reject) => {
    const replies: EngineReply[] = []
    client.request(request, reply => { replies.push(reply); if (!reply.partial) resolve(replies) }, () => reject(new Error('failed')))
  })
  const depths = (await collect(task({ depth: 5, budget: 2000 }))).map(reply => reply.depth)
  expect(depths).toEqual([1, 2, 3, 4, 5])
  expect((await collect(task({ kind: 'play', bookDepth: 4 }))).at(-1)?.book).toBe(true)
  const game = new Chess()
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) game.move(move)
  const review = (await collect(task({ kind: 'review', moves: game.history({ verbose: true }) }))).at(-1)
  expect(review?.review?.classifications).toHaveLength(4)
  expect(review?.review?.classifications[2].label).toBe('blunder')
  client.dispose()
})
