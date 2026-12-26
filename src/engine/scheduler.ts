import { type Board, wire } from './board'
import { pickBookMove } from './openingBook'
import type { EngineCancel, EngineMessage, EngineReply, EngineTask } from './protocol'
import { reviewGame } from './review'
import { type SearchResult, analyse, chooseLine, drain, replay } from './search'
import { TranspositionTable } from './tt'

/** Milliseconds of search between checks for new messages. */
const SLICE = 12
const priority = ['play', 'eval', 'review'] as const
type Update = Omit<EngineReply, 'id'>
type Job = Generator<Update | null, Update>

/** A natural-looking slip: a legal move that loses something, but not absurdly much. */
function slip(board: Board, rate: number, table: TranspositionTable) {
  const { lines = [], ...rest } = drain(analyse(board, { depth: 2, budget: 60, multiPv: 256, table }))
  const sign = board.side ? -1 : 1
  const limit = 90 + 1500 * rate
  const options = lines.slice(1).filter(line => sign * (rest.score - line.score) <= limit)
  const line = options[Math.floor(Math.random() * options.length)]
  return line ? { ...rest, move: line.bestMove } : null
}

function* play(task: EngineTask, table: TranspositionTable): Job {
  const board = replay(task.fen, task.moves)
  const { variety = 1, aggression = 0, blunderRate = 0 } = task
  // Shallow bots must not inherit deeper results from earlier searches.
  table.clear()
  if (task.moves.length < (task.bookDepth ?? 0)) {
    const move = pickBookMove(board, task.openings)
    if (move) return { move: wire(move), score: 0, book: true }
  }
  if (Math.random() < blunderRate) {
    const mistake = slip(board, blunderRate, table)
    if (mistake) return mistake
    table.clear()
  }
  const result = yield* quietly(analyse(board, { depth: task.depth, budget: task.budget, multiPv: variety, slice: SLICE, table }))
  if (!result.lines) return result
  return { ...result, move: chooseLine(result.lines, board.side ? 'b' : 'w', variety, aggression).bestMove }
}
/** Passes on pauses but not interim results. */
function* quietly(search: Generator<SearchResult | null, SearchResult>): Generator<null, SearchResult> {
  for (;;) {
    const step = search.next()
    if (step.done) return step.value
    if (!step.value) yield null
  }
}
function* review(task: EngineTask, table: TranspositionTable): Job {
  const run = reviewGame(task.fen, task.moves, { depth: task.depth, budget: task.budget, slice: SLICE, table })
  for (;;) {
    const step = run.next()
    if (step.done) {
      const { score, ...details } = step.value
      return { score, move: null, accuracy: details.accuracy, review: details }
    }
    yield step.value === null ? null : { score: 0, move: null, progress: step.value }
  }
}

/** Resolves in a later task, after messages already waiting have been delivered. */
function macrotask() {
  return new Promise<void>(resolve => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => { port1.close(); resolve() }
    port2.postMessage(null)
  })
}

/**
 * Runs tasks cooperatively on one thread. Searches pause every few milliseconds, so a bot move
 * overtakes analysis, analysis overtakes a review, and a newer task replaces an older one of its kind.
 */
export function createScheduler(post: (reply: EngineReply) => void, breathe: () => Promise<void> = macrotask) {
  const jobs = new Map<EngineTask['kind'], { id: number; run: Job }>()
  const analysis = new TranspositionTable(19)
  const games = new TranspositionTable(17)
  let running = false

  function start(task: EngineTask): Job {
    if (task.kind === 'play') return play(task, games)
    if (task.kind === 'review') return review(task, analysis)
    return (function* () {
      const board = replay(task.fen, task.moves)
      return yield* analyse(board, { depth: task.depth, budget: task.budget, multiPv: task.multiPv, slice: SLICE, table: analysis })
    })()
  }
  async function pump() {
    if (running) return
    running = true
    // Let a burst of messages settle so only the newest of each kind runs.
    await breathe()
    for (;;) {
      const kind = priority.find(candidate => jobs.has(candidate))
      const job = kind && jobs.get(kind)
      if (!kind || !job) break
      try {
        const { done, value } = job.run.next()
        if (done) jobs.delete(kind)
        if (value) post(done ? { id: job.id, ...value } : { id: job.id, ...value, partial: true })
      } catch (error) {
        jobs.delete(kind)
        post({ id: job.id, score: 0, move: null, error: error instanceof Error ? error.message : String(error) })
      }
      await breathe()
    }
    running = false
  }
  return (message: EngineMessage | EngineCancel) => {
    if ('cancel' in message) {
      for (const [kind, job] of jobs) if (job.id === message.id) jobs.delete(kind)
      return
    }
    jobs.set(message.task.kind, { id: message.id, run: start(message.task) })
    void pump()
  }
}
