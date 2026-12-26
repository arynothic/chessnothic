import type { EngineCancel, EngineMessage, EngineReply, EngineTask } from './protocol'

export type EnginePort = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>
interface Pending {
  message: EngineMessage
  receive: (reply: EngineReply) => void
  fail: () => void
  retried: boolean
}

/**
 * Owns one long-lived engine worker. Only the latest request of each kind stays live. If the
 * worker crashes or goes silent it is replaced and outstanding requests are retried once.
 */
export class EngineClient {
  private worker: EnginePort | null = null
  private readonly pending = new Map<number, Pending>()
  private nextId = 1
  private watchdog: ReturnType<typeof setTimeout> | undefined

  constructor(private readonly spawn: () => EnginePort, private readonly silence = 10000) {}

  /** Calls `receive` for each interim and final reply. Returns a function that cancels the request. */
  request(task: EngineTask, receive: (reply: EngineReply) => void, fail: () => void) {
    for (const [id, other] of this.pending) if (other.message.task.kind === task.kind) this.cancel(id)
    const id = this.nextId++
    // Moves may be chess.js class instances; send only plain fields.
    const moves = task.moves.map(({ from, to, promotion }) => ({ from, to, promotion }))
    const message = { id, task: { ...task, moves } }
    this.pending.set(id, { message, receive, fail, retried: false })
    this.post(message)
    return () => this.cancel(id)
  }
  dispose() {
    this.pending.clear()
    this.drop()
  }

  private cancel(id: number) {
    if (!this.pending.delete(id)) return
    if (this.worker) this.post({ id, cancel: true })
  }
  private post(message: EngineMessage | EngineCancel) {
    try {
      this.worker ??= this.connect()
      this.worker.postMessage(message)
      this.watch()
    } catch { this.recover() }
  }
  private connect() {
    const worker = this.spawn()
    worker.onmessage = ({ data }: MessageEvent<EngineReply>) => {
      if (this.worker !== worker) return
      const request = this.pending.get(data.id)
      if (request && !data.partial) this.pending.delete(data.id)
      this.watch()
      if (!request) return
      if (data.error) request.fail()
      else request.receive(data)
    }
    worker.onerror = worker.onmessageerror = () => { if (this.worker === worker) this.recover() }
    return worker
  }
  /** Any message proves the worker is alive, so the timer restarts on each one. */
  private watch() {
    clearTimeout(this.watchdog)
    if (this.pending.size) this.watchdog = setTimeout(() => this.recover(), this.silence)
  }
  private drop() {
    clearTimeout(this.watchdog)
    this.worker?.terminate()
    this.worker = null
  }
  private recover() {
    this.drop()
    const failed: Pending[] = [], retry: Pending[] = []
    for (const request of this.pending.values()) (request.retried ? failed : retry).push(request)
    for (const request of failed) this.pending.delete(request.message.id)
    for (const request of retry) request.retried = true
    for (const request of retry) if (this.pending.has(request.message.id)) this.post(request.message)
    for (const request of failed) request.fail()
  }
}
