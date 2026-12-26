import type { Chess, Square } from 'chess.js'
import { Board, fromOf, toOf, uci, wire } from './board'
import { evaluateBoard } from './eval'
import { BLACK, KING, PAWN, QUEEN, exchange } from './pieces'
import { EXACT, LOWER, TranspositionTable, UPPER } from './tt'

export type EngineMove = { from: Square; to: Square; promotion?: string }
/** One candidate line. Scores are centipawns from White's point of view. */
export interface EngineLine {
  score: number
  depth: number
  nodes: number
  nps: number
  bestMove: EngineMove
  uci: string
  san: string[]
  sanLine: string
}
export interface SearchResult {
  move: EngineMove | null
  score: number
  /** The fields below are absent when the game is already over. */
  depth?: number
  nodes?: number
  nps?: number
  time?: number
  lines?: EngineLine[]
}
export interface SearchOptions {
  depth: number
  /** Milliseconds of actual search time; pauses between slices are not counted. */
  budget: number
  multiPv?: number
  /** Pause after roughly this many milliseconds so the caller can handle other work. */
  slice?: number
  table?: TranspositionTable
}
export const MATE = 30000
export const isMate = (score: number) => Math.abs(score) > MATE - 1000

const MAX_PLY = 96
const WIDTH = 256
const INFINITE = 32000
const LINE_LENGTH = 12
const reductions = Array.from({ length: 64 * 64 }, (_, index) => {
  const depth = index >> 6, count = index & 63
  return depth && count ? Math.floor(.5 + Math.log(depth) * Math.log(count) / 2.1) : 0
})

interface RootMove { move: number; score: number; line: number[] }

class Searcher {
  nodes = 0
  stopped = false
  private limit = Infinity
  private readonly origin: number
  private readonly moves = new Int32Array(MAX_PLY * WIDTH)
  private readonly ranks = new Int32Array(MAX_PLY * WIDTH)
  private readonly killers = new Int32Array(MAX_PLY * 2)
  private readonly history = new Int32Array(16 * 128)
  /** Triangular principal-variation table. */
  private readonly variation = new Int32Array(MAX_PLY * MAX_PLY)
  private readonly lengths = new Int32Array(MAX_PLY)

  constructor(private readonly board: Board, private readonly table: TranspositionTable) { this.origin = board.height }

  /** Searches one depth over the given root moves, updating `roots` best-first. False if interrupted. */
  iterate(roots: RootMove[], skip: number, depth: number, limit: number) {
    this.limit = limit
    this.stopped = false
    const previous = roots[skip].score
    let margin = depth > 4 && !isMate(previous) ? 30 : INFINITE
    let alpha = Math.max(-INFINITE, previous - margin), beta = Math.min(INFINITE, previous + margin)
    for (;;) {
      const best = this.root(roots, skip, depth, alpha, beta)
      if (this.stopped) return false
      if (best > alpha && best < beta) return true
      margin *= 4
      if (margin > 1000) margin = INFINITE
      if (best <= alpha) alpha = Math.max(-INFINITE, best - margin)
      else beta = Math.min(INFINITE, best + margin)
    }
  }
  private root(roots: RootMove[], skip: number, depth: number, alpha: number, beta: number) {
    const { board } = this
    let best = -INFINITE
    for (let index = skip; index < roots.length; index++) {
      const root = roots[index]
      board.make(root.move)
      let score = 0
      if (index > skip) score = -this.search(depth - 1, -alpha - 1, -alpha, 1, true)
      if (index === skip || score > alpha && !this.stopped) score = -this.search(depth - 1, -beta, -alpha, 1, true)
      board.unmake(root.move)
      if (this.stopped) return best
      if (score <= best) continue
      best = score
      root.score = score
      if (score > alpha || index === skip) {
        root.line = [root.move, ...this.variation.subarray(MAX_PLY, MAX_PLY + this.lengths[1])]
        // The new favourite leads, which also makes a resumed iteration start from it.
        roots.splice(index, 1)
        roots.splice(skip, 0, root)
      }
      alpha = Math.max(alpha, score)
      if (alpha >= beta) break
    }
    return best
  }

  private search(depth: number, alpha: number, beta: number, ply: number, allowNull: boolean): number {
    const { board, table } = this
    this.lengths[ply] = 0
    const checked = board.inCheck()
    if (checked) depth++
    if (depth <= 0) return this.quiesce(alpha, beta, ply)
    if ((++this.nodes & 1023) === 0 && performance.now() >= this.limit) this.stopped = true
    if (this.stopped) return 0
    if (this.drawn(checked)) return 0
    if (ply >= MAX_PLY - 1) return this.standing()
    alpha = Math.max(alpha, ply - MATE)
    beta = Math.min(beta, MATE - ply - 1)
    if (alpha >= beta) return alpha

    const pv = beta - alpha > 1
    const { low, high } = board
    const slot = table.find(low, high)
    let hashMove = 0
    if (slot >= 0) {
      hashMove = table.move(slot)
      if (!pv && table.depth(slot) >= depth) {
        const score = table.score(slot, ply), bound = table.bound(slot)
        if (bound === EXACT || bound === LOWER && score >= beta || bound === UPPER && score <= alpha) return score
      }
    }
    if (!hashMove && depth > 4) depth--

    const standing = checked ? -INFINITE : this.standing()
    if (!pv && !checked && !isMate(beta)) {
      if (depth <= 5 && standing - 85 * depth >= beta) return standing
      if (allowNull && depth >= 3 && standing >= beta && this.hasPieces()) {
        board.makeNull()
        const score = -this.search(depth - 3 - (depth >> 2), -beta, 1 - beta, ply + 1, false)
        board.unmakeNull()
        if (this.stopped) return 0
        if (score >= beta) return isMate(score) ? beta : score
      }
    }

    const start = ply * WIDTH
    const end = board.generate(this.moves, start)
    this.order(start, end, hashMove, ply)
    const before = alpha
    let best = -INFINITE, bestMove = 0, played = 0
    for (let at = start; at < end; at++) {
      const move = this.pick(at, end)
      const rank = this.ranks[at]
      const noisy = board.isCapture(move) || move >> 14 & 7
      const piece = board.squares[fromOf(move)]
      if (!pv && !checked && !noisy && played && !isMate(best) && depth <= 4) {
        if (played > 4 + depth * depth || standing + 90 + 90 * depth <= alpha) continue
      }
      if (!board.make(move)) continue
      played++
      let score: number
      if (played === 1) score = -this.search(depth - 1, -beta, -alpha, ply + 1, true)
      else {
        let reduce = 0
        if (depth >= 3 && played > 3 && !checked && (!noisy || rank < 0)) {
          reduce = reductions[Math.min(depth, 63) << 6 | Math.min(played, 63)] - (pv ? 1 : 0) - (rank > 4000 ? 1 : 0)
          reduce = Math.max(0, Math.min(depth - 2, reduce))
        }
        score = -this.search(depth - 1 - reduce, -alpha - 1, -alpha, ply + 1, true)
        if (reduce && score > alpha) score = -this.search(depth - 1, -alpha - 1, -alpha, ply + 1, true)
        if (score > alpha && score < beta) score = -this.search(depth - 1, -beta, -alpha, ply + 1, true)
      }
      board.unmake(move)
      if (this.stopped) return 0
      if (score > best) { best = score; bestMove = move }
      if (score <= alpha) continue
      alpha = score
      this.extend(ply, move)
      if (alpha < beta) continue
      if (!noisy) this.reward(piece, move, depth, ply, start, at)
      break
    }
    if (!played) return checked ? ply - MATE : 0
    table.store(low, high, best > before ? bestMove : 0, best, depth, best >= beta ? LOWER : best > before ? EXACT : UPPER, ply)
    return best
  }

  /** Resolves captures, promotions and check evasions so leaves are only evaluated when calm. */
  private quiesce(alpha: number, beta: number, ply: number): number {
    const { board } = this
    if ((++this.nodes & 1023) === 0 && performance.now() >= this.limit) this.stopped = true
    if (this.stopped) return 0
    const checked = board.inCheck()
    if (this.drawn(checked)) return 0
    const standing = this.standing()
    if (ply >= MAX_PLY - 1) return standing
    let best = checked ? ply - MATE : standing
    if (best >= beta) return best
    alpha = Math.max(alpha, best)
    const start = ply * WIDTH
    const end = board.generate(this.moves, start, !checked)
    this.order(start, end, 0, ply)
    for (let at = start; at < end; at++) {
      const move = this.pick(at, end)
      if (!checked) {
        if (this.ranks[at] < 0) break
        if (!(move >> 14 & 7) && standing + 180 + (exchange[board.squares[toOf(move)] & 7] || exchange[PAWN]) <= alpha) continue
      }
      if (!board.make(move)) continue
      const score = -this.quiesce(-beta, -alpha, ply + 1)
      board.unmake(move)
      if (this.stopped) return 0
      if (score > best) best = score
      if (score > alpha) alpha = score
      if (alpha >= beta) break
    }
    return best
  }

  private standing() { return (this.board.side === BLACK ? -1 : 1) * evaluateBoard(this.board) + 10 }
  private drawn(checked: boolean) {
    const { board } = this
    if (board.quiet >= 100) return !checked || board.legalMoves().length > 0
    // One repeat inside the search is enough; positions from the real game must recur twice.
    if (board.quiet >= 4 && (board.repetitions(this.origin) > 0 || board.repetitions() > 1)) return true
    return board.insufficientMaterial()
  }
  /** Null-move pruning is unsound in king-and-pawn endings, where zugzwang is common. */
  private hasPieces() {
    const { board } = this
    const color = board.side >> 3
    for (let index = 0; index < board.counts[color]; index++) {
      const type = board.squares[board.pieces[color * 16 + index]] & 7
      if (type !== PAWN && type !== KING) return true
    }
    return false
  }
  private order(start: number, end: number, hashMove: number, ply: number) {
    const { board, moves, ranks, killers, history } = this
    for (let at = start; at < end; at++) {
      const move = moves[at]
      const victim = move >> 14 & 7 ? QUEEN : board.squares[toOf(move)] & 7 || (board.isCapture(move) ? PAWN : 0)
      const piece = board.squares[fromOf(move)]
      if (move === hashMove) ranks[at] = 1 << 30
      else if (victim) {
        const attacker = piece & 7
        const gain = (1 << 24) + exchange[victim] * 16 - attacker
        ranks[at] = exchange[victim] >= exchange[attacker] && !(move >> 14 & 7) || board.see(move) >= 0 ? gain : gain - (1 << 26)
      } else ranks[at] = move === killers[ply * 2] ? 1 << 22 : move === killers[ply * 2 + 1] ? (1 << 22) - 1 : history[piece << 7 | toOf(move)]
    }
  }
  /** Selection step: brings the best remaining move to `at`. Most nodes cut off after a few. */
  private pick(at: number, end: number) {
    const { moves, ranks } = this
    let best = at
    for (let index = at + 1; index < end; index++) if (ranks[index] > ranks[best]) best = index
    const move = moves[best], rank = ranks[best]
    moves[best] = moves[at]; ranks[best] = ranks[at]
    moves[at] = move; ranks[at] = rank
    return move
  }
  /** Killer and history updates after a quiet cutoff; quiet moves tried earlier lose standing. */
  private reward(piece: number, move: number, depth: number, ply: number, start: number, at: number) {
    const { board, moves, killers, history } = this
    if (killers[ply * 2] !== move) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = move }
    const bonus = Math.min(depth * depth * 8, 1200)
    const adjust = (index: number, change: number) => { history[index] += change - Math.trunc(history[index] * Math.abs(change) / 16384) }
    adjust(piece << 7 | toOf(move), bonus)
    for (let index = start; index < at; index++) {
      const other = moves[index]
      if (!board.isCapture(other)) adjust(board.squares[fromOf(other)] << 7 | toOf(other), -bonus)
    }
  }
  private extend(ply: number, move: number) {
    const row = ply * MAX_PLY, next = row + MAX_PLY
    const length = this.lengths[ply + 1]
    this.variation[row] = move
    for (let index = 0; index < length; index++) this.variation[row + 1 + index] = this.variation[next + index]
    this.lengths[ply] = length + 1
  }
}

function toSan(board: Board, line: number[]) {
  const san: string[] = [], made: number[] = []
  for (const move of line.slice(0, LINE_LENGTH)) {
    const text = board.san(move)
    if (!board.make(move)) break
    san.push(text)
    made.push(move)
  }
  while (made.length) board.unmake(made.pop() as number)
  return san
}
/** Score of a finished position, or null while play can continue. */
function terminal(board: Board, legal: number) {
  if (!legal) return board.inCheck() ? board.side === BLACK ? MATE : -MATE : 0
  return board.insufficientMaterial() || board.quiet >= 100 || board.repetitions() >= 2 ? 0 : null
}
let shared: TranspositionTable | undefined

/**
 * Iterative deepening as a coroutine. It yields a result after every completed depth and null
 * whenever a time slice runs out. An interrupted depth restarts on resume, but the
 * transposition table replays the finished part almost for free.
 */
export function* analyse(board: Board, options: SearchOptions): Generator<SearchResult | null, SearchResult> {
  const { depth: maximum, budget, multiPv = 1 } = options
  const table = options.table ?? (shared ??= new TranspositionTable())
  const legal = board.legalMoves()
  const over = terminal(board, legal.length)
  if (over !== null) return { move: null, score: over }
  const sign = board.side === BLACK ? -1 : 1
  const searcher = new Searcher(board, table)
  const roots: RootMove[] = legal.map(move => ({ move, score: 0, line: [move] }))
  const count = Math.min(Math.max(1, multiPv), roots.length)
  let result: SearchResult = { move: wire(legal[0]), score: sign * evaluateBoard(board) }
  let spent = 0, slice = options.slice ?? Infinity
  table.age()
  for (let depth = 1; depth <= Math.min(maximum, MAX_PLY / 2); depth++) {
    for (let index = 0; index < count;) {
      const begin = performance.now()
      // Depth one always completes, so every caller receives a searched move.
      const limit = depth === 1 ? Infinity : begin + Math.min(slice, budget - spent)
      const finished = searcher.iterate(roots, index, depth, limit)
      spent += performance.now() - begin
      if (finished) { index++; continue }
      if (spent >= budget) return result
      yield null
      slice *= 1.15
    }
    const best = roots.slice(0, count).sort((a, b) => b.score - a.score)
    roots.splice(0, count, ...best)
    const nps = Math.round(searcher.nodes / Math.max(spent, .1) * 1000)
    const lines = best.map(({ move, score, line }): EngineLine => {
      const san = toSan(board, line)
      return { score: sign * score, depth, nodes: searcher.nodes, nps, bestMove: wire(move), uci: uci(move), san, sanLine: san.join(' ') }
    })
    result = { move: lines[0].bestMove, score: lines[0].score, depth, nodes: searcher.nodes, nps, time: spent, lines }
    // Stop once every line is a mate proven at full width, or when another depth will not fit.
    if (best.every(({ score }) => isMate(score) && MATE - Math.abs(score) <= depth) || spent > budget * .6) return result
    if (depth < maximum) yield result
  }
  return result
}
export function drain<T>(run: Generator<unknown, T>) {
  for (;;) {
    const step = run.next()
    if (step.done) return step.value
  }
}

/** Picks a playable move from candidate lines: small `variety` stays close to the best score. */
export function chooseLine(lines: EngineLine[], side: 'w' | 'b', variety = 1, aggression = 0, random = Math.random) {
  const sign = side === 'w' ? 1 : -1
  const [top] = lines
  // Forcing moves are recognisable from SAN alone.
  const taste = (line: EngineLine) => /[x+]/.test(line.san[0] ?? '') ? aggression : 0
  const margin = 15 + 25 * (variety - 1)
  const options = lines.slice(0, Math.max(1, variety)).filter(line => line === top || variety > 1 && sign * (top.score - line.score) <= margin)
  const values = options.map(line => sign * line.score + taste(line))
  const peak = Math.max(...values)
  const weights = values.map(value => Math.exp((value - peak) / (margin / 2)))
  let roll = random() * weights.reduce((sum, weight) => sum + weight, 0)
  return options.find((_, index) => (roll -= weights[index]) < 0) ?? top
}

/** Rebuilds the search board, including the moves needed to recognise repetitions. */
export function boardOf(game: Chess) {
  const moves = game.history({ verbose: true })
  return replay(moves[0]?.before ?? game.fen(), moves)
}
export function replay(fen: string, moves: readonly EngineMove[]) {
  const board = new Board(fen)
  for (const move of moves) {
    const found = board.find(move)
    if (!found) throw new Error(`Illegal move ${move.from}${move.to}`)
    board.make(found)
  }
  return board
}

export function evaluate(game: Chess) { return evaluateBoard(new Board(game.fen())) }

export function search(game: Chess, depth = 3, budget = 300, variety = 1, aggression = 0, options: Partial<SearchOptions> = {}): SearchResult {
  const multiPv = Math.max(options.multiPv ?? 1, variety)
  const result = drain(analyse(boardOf(game), { depth, budget, ...options, multiPv }))
  if (!result.lines || variety <= 1 && !aggression) return result
  return { ...result, move: chooseLine(result.lines, game.turn(), variety, aggression).bestMove }
}

export function evaluationLabel(score: number) {
  if (Math.abs(score) > MATE - 100) return `${score < 0 ? '−' : ''}M${Math.max(1, Math.ceil((MATE - Math.abs(score)) / 2))}`
  return score === 0 ? '0.0' : `${score > 0 ? '+' : '−'}${(Math.abs(score) / 100).toFixed(1)}`
}

export function estimatedAccuracy(scores: number[], first: 'w' | 'b') {
  const totals = { w: 0, b: 0 }
  const counts = { w: 0, b: 0 }
  const chance = (score: number) => 1 / (1 + Math.exp(-score / 280))
  scores.slice(1).forEach((score, index) => {
    const color = index % 2 === 0 ? first : first === 'w' ? 'b' : 'w'
    const sign = color === 'w' ? 1 : -1
    const loss = Math.max(0, chance(sign * scores[index]) - chance(sign * score))
    totals[color] += 100 * Math.exp(-4 * loss)
    counts[color]++
  })
  return { w: counts.w ? Math.round(totals.w / counts.w) : null, b: counts.b ? Math.round(totals.b / counts.b) : null }
}
