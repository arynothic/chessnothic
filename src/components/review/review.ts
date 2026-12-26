import { Chess, type Color, type Move, type PieceSymbol } from 'chess.js'
import { values } from '@/utils/chess'
import { matchOpening } from '@/utils/openings'

export const classifications = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'] as const
export type Classification = (typeof classifications)[number]
export type Accuracy = Record<Color, number | null>

export const MATE = 30000
const isMate = (score: number) => Math.abs(score) > MATE - 1000

/** One engine candidate. Scores are centipawns from White's side; mates are 30000 minus the ply count. */
export interface EngineLine {
  score: number
  /** Moves to mate, positive when White mates. Overrides `score` when set. */
  mate?: number | null
  /** Continuation in SAN or UCI. */
  moves: string[]
  depth?: number
}
export interface ReviewedMove {
  ply: number
  san: string
  color: Color
  classification: Classification
  before: number
  after: number
  /** Win percentage given away by the mover. */
  loss: number
  bestSan?: string
}
export interface RetryTarget { ply: number; fen: string; move: ReviewedMove }

/** White's winning chances, 0–100. */
export function winPercent(score: number) {
  if (isMate(score)) return score > 0 ? 100 : 0
  return 100 / (1 + Math.exp(-0.00368208 * score))
}
export function scoreLabel(score: number, mate?: number | null) {
  if (mate) return `${mate < 0 ? '−' : ''}M${Math.abs(mate)}`
  if (isMate(score)) {
    const moves = Math.ceil((MATE - Math.abs(score)) / 2)
    return moves ? `${score < 0 ? '−' : ''}M${moves}` : score > 0 ? '1–0' : '0–1'
  }
  const pawns = (Math.abs(score) / 100).toFixed(1)
  return pawns === '0.0' ? '0.0' : `${score > 0 ? '+' : '−'}${pawns}`
}

/** Converts a SAN or UCI line to SAN, stopping at the first illegal move. */
export function toSan(fen: string, moves: readonly string[]): string[] {
  const result: string[] = []
  try {
    const game = new Chess(fen)
    for (const move of moves) {
      const uci = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(move)
      result.push(game.move(uci ? { from: uci[1], to: uci[2], promotion: uci[3] } : move).san)
    }
  } catch { /* Keep the legal part. */ }
  return result
}

/** Whether the moved piece can be won for clearly less than it is worth. */
function isSacrifice(move: Move) {
  if (move.piece === 'p' || move.piece === 'k' || move.promotion) return false
  const game = new Chess(move.after)
  const gained = move.captured ? values[move.captured] : 0
  const risk = values[move.piece] - gained
  if (risk < 200) return false
  const captures = game.moves({ verbose: true }).filter(reply => reply.to === move.to && reply.captured)
  if (!captures.length) return false
  const guarded = game.attackers(move.to, move.color).length > 0
  return captures.some(reply => risk - (guarded ? values[reply.piece] : 0) >= 200)
}

export interface ReviewInput {
  start: string
  history: readonly Move[]
  /** White-side score for every position, including the start. */
  scores: readonly number[]
  /** Best move (SAN or UCI) in the position before each ply. */
  bestMoves?: readonly (string | null | undefined)[]
  /** White-side score of the second-best move before each ply. Enables "Great". */
  secondScores?: readonly (number | null | undefined)[]
  /** Upstream labels, which win over derived ones. */
  classifications?: readonly (Classification | null | undefined)[]
  /** Set for shallow local scores. Limits labels to what they can support. */
  estimated?: boolean
}
export function reviewMoves({ start, history, scores, bestMoves, secondScores, classifications: given, estimated }: ReviewInput): ReviewedMove[] {
  const book = matchOpening(start, history.map(move => move.san))?.ply ?? 0
  let previousLoss = 0
  return history.map((move, index) => {
    const sign = move.color === 'w' ? 1 : -1
    const chance = (score: number) => move.color === 'w' ? winPercent(score) : 100 - winPercent(score)
    const [before, after] = [scores[index], scores[index + 1]]
    const loss = Math.max(0, chance(before) - chance(after))
    const suggested = bestMoves?.[index]
    const bestSan = suggested ? toSan(move.before, [suggested])[0] : undefined
    const mates = move.san.endsWith('#')
    const isBest = mates || bestSan === move.san
    const second = secondScores?.[index]
    let classification: Classification
    if (index < book && loss < 15) classification = 'book'
    else if (!isBest && loss >= 10 && previousLoss >= 10 && chance(before) >= 65 && chance(after) >= 40) classification = 'miss'
    else if (!isBest && loss >= 20) classification = 'blunder'
    else if (!isBest && loss >= 10) classification = 'mistake'
    else if (!isBest && loss >= 5) classification = 'inaccuracy'
    else if (!estimated && loss < 2 && !mates && chance(after) >= 45 && chance(before) < 97 && isSacrifice(move)) classification = 'brilliant'
    else if (!estimated && isBest && typeof second === 'number' && chance(before) - chance(second) >= 12 && sign * second < 700) classification = 'great'
    else if (isBest) classification = 'best'
    else classification = loss < 2 ? 'excellent' : 'good'
    previousLoss = loss
    return { ply: index + 1, san: move.san, color: move.color, classification: given?.[index] ?? classification, before, after, loss, bestSan }
  })
}

export function accuracyOf(moves: readonly ReviewedMove[]): Accuracy {
  const average = (color: Color) => {
    const own = moves.filter(move => move.color === color)
    if (!own.length) return null
    const total = own.reduce((sum, { loss, classification }) => sum
      + (classification === 'book' ? 100 : Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669))), 0)
    return Math.round(total / own.length)
  }
  return { w: average('w'), b: average('b') }
}

const keyMoments = new Set<Classification>(['brilliant', 'great', 'mistake', 'miss', 'blunder'])
export const isKeyMoment = (move: ReviewedMove) => keyMoments.has(move.classification)
export const isRetryable = ({ classification }: ReviewedMove) => classification === 'mistake' || classification === 'blunder' || classification === 'miss'

export function feedback(move: ReviewedMove, estimated = false): string {
  const chance = (score: number) => Math.round(move.color === 'w' ? winPercent(score) : 100 - winPercent(score))
  const swing = `Winning chances went from ${chance(move.before)}% to ${chance(move.after)}%.`
  const better = move.bestSan && move.bestSan !== move.san
    ? estimated ? ` A quick look prefers ${move.bestSan}.` : ` ${move.bestSan} was stronger.` : ''
  if (move.san.endsWith('#')) return 'Checkmate. That ends the game.'
  switch (move.classification) {
    case 'brilliant': return 'A sound sacrifice. The material comes back with interest or leads to an attack.'
    case 'great': return 'The one move that holds the position together. Every alternative was clearly worse.'
    case 'best': return estimated ? 'This matches the top choice of a quick look.' : 'The engine’s first choice.'
    case 'excellent': return `Nearly as good as the top choice.${better}`
    case 'good': return `A solid move that gives away very little.${better}`
    case 'book': return 'A known opening move.'
    case 'inaccuracy': return `Playable, but it loses some ground. ${swing}${better}`
    case 'mistake': return `This hands over a real advantage. ${swing}${better}`
    case 'miss': return `Your opponent’s last move left a chance here, and this lets it go. ${swing}${better}`
    case 'blunder': return `This changes the course of the game. ${swing}${better}`
  }
}

/* A small local evaluator: one ply, then captures. It fills in until engine data arrives. */
const pieceValue = (type: PieceSymbol) => type === 'k' ? 0 : values[type]
const center = [0, 1, 2, 3, 3, 2, 1, 0]
function standing(game: Chess) {
  let score = 0
  game.board().forEach((row, y) => row.forEach((piece, x) => {
    if (!piece) return
    const rank = piece.color === 'w' ? 7 - y : y
    const placement = piece.type === 'p' ? rank * 5 + center[x] * 3
      : piece.type === 'n' || piece.type === 'b' ? (center[x] + center[rank]) * 6
        : piece.type === 'k' ? (rank === 0 && (x === 2 || x === 6) ? 25 : 0) : center[x] * 2
    score += (piece.color === 'w' ? 1 : -1) * (pieceValue(piece.type) + placement)
  }))
  return game.turn() === 'w' ? score : -score
}
function settle(game: Chess, alpha: number, beta: number, depth: number): number {
  const stand = standing(game)
  if (depth === 0 || stand >= beta) return stand
  let best = Math.max(alpha, stand)
  const captures = game.moves({ verbose: true }).filter(move => move.captured || move.promotion)
    .sort((a, b) => (b.captured ? values[b.captured] : 0) - (a.captured ? values[a.captured] : 0) || pieceValue(a.piece) - pieceValue(b.piece))
  for (const move of captures) {
    game.move(move)
    const score = -settle(game, -beta, -best, depth - 1)
    game.undo()
    if (score >= beta) return score
    best = Math.max(best, score)
  }
  return best
}
/** Finds up to `count` candidate moves. Results are rough and ordered best first for the side to move. */
export function quickLook(fen: string, count = 1): { score: number; lines: EngineLine[] } {
  const game = new Chess(fen)
  const sign = game.turn() === 'w' ? 1 : -1
  if (game.isCheckmate()) return { score: -sign * MATE, lines: [] }
  if (game.isDraw()) return { score: 0, lines: [] }
  const top: { score: number; san: string }[] = []
  const moves = game.moves({ verbose: true })
    .sort((a, b) => (b.captured ? values[b.captured] : 0) - (a.captured ? values[a.captured] : 0))
  for (const move of moves) {
    const floor = top.length < count ? -MATE : top[top.length - 1].score
    game.move(move)
    const score = move.san.endsWith('#') ? MATE - 1 : game.isDraw() ? 0 : -settle(game, -MATE, -floor, 5)
    game.undo()
    if (top.length === count && score <= floor) continue
    top.push({ score, san: move.san })
    top.sort((a, b) => b.score - a.score)
    top.length = Math.min(top.length, count)
  }
  return { score: sign * top[0].score, lines: top.map(({ score, san }) => ({ score: sign * score, moves: [san] })) }
}

/**
 * Corrects shallow scores with what the game showed later. When the expected best move was played,
 * the position was worth what it led to, so sacrifices are not mistaken for blunders.
 */
export function refineScores(scores: readonly number[], bestMoves: readonly (string | undefined)[], history: readonly Move[]) {
  const refined = [...scores]
  for (let ply = history.length - 1; ply >= 0; ply--) {
    if (bestMoves[ply] === history[ply].san) refined[ply] = refined[ply + 1]
  }
  return refined
}

export const sideName = (color: Color) => color === 'w' ? 'White' : 'Black'
