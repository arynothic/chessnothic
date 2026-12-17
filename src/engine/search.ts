import { Chess, type Move, type Square } from 'chess.js'
import { values } from '../utils/chess'

export type EngineMove = { from: Square; to: Square; promotion?: string }
export const MATE = 30000
const interrupted = Symbol('search budget')

const center = [0, 1, 2, 3, 3, 2, 1, 0]
const tables = {
  p: (file: number, rank: number) => rank * 8 + center[file] * (rank > 1 ? 5 : 1),
  n: (file: number, rank: number) => (center[file] + center[rank]) * 12 - 34,
  b: (file: number, rank: number) => (center[file] + center[rank]) * 5 - 10,
  r: (file: number, rank: number) => (rank === 6 ? 18 : 0) + center[file] * 3,
  q: (file: number, rank: number) => (center[file] + center[rank]) * 3,
  k: (file: number, rank: number) => rank === 0 && (file === 2 || file === 6) ? 24 : -rank * 10,
}

export function evaluate(game: Chess) {
  const board = game.board()
  const endgame = board.flat().filter(piece => piece && piece.type !== 'k')
    .reduce((sum, piece) => sum + (piece ? values[piece.type] : 0), 0) < 2400
  let score = 0
  board.forEach((row, y) => row.forEach((piece, x) => {
    if (!piece) return
    const rank = piece.color === 'w' ? 7 - y : y
    const bonus = piece.type === 'k' && endgame ? (center[x] + center[rank]) * 9 : tables[piece.type](x, rank)
    score += (piece.color === 'w' ? 1 : -1) * (values[piece.type] + bonus)
  }))
  return score
}
const priority = (move: Move) => (move.captured ? 10 * values[move.captured] - values[move.piece] : 0)
  + (move.promotion ? values[move.promotion] : 0)
const ordered = (moves: Move[]) => moves.sort((a, b) => priority(b) - priority(a))
const wire = ({ from, to, promotion }: Move): EngineMove => ({ from, to, promotion })

export function search(game: Chess, depth = 3, budget = 300, variety = 1, aggression = 0) {
  const deadline = performance.now() + budget
  const roots = ordered(game.moves({ verbose: true }))
  const sign = game.turn() === 'w' ? 1 : -1
  const draw = () => game.isInsufficientMaterial() || game.isDrawByFiftyMoves() || game.isThreefoldRepetition()
  if (!roots.length || draw()) return { move: null, score: !roots.length && game.isCheck() ? -sign * MATE : 0 }
  const visit = (move: Move, run: () => number) => {
    game.move(move)
    try { return run() } finally { game.undo() }
  }
  function negamax(level: number, alpha: number, beta: number, ply: number, quiet: number): number {
    if (performance.now() >= deadline) throw interrupted
    const moves = game.moves({ verbose: true })
    const checked = game.isCheck()
    if (!moves.length) return checked ? -MATE + ply : 0
    if (draw()) return 0
    if (level <= 0) {
      const standing = (game.turn() === 'w' ? 1 : -1) * evaluate(game)
      if (!quiet) return standing
      if (!checked) {
        if (standing >= beta) return standing
        alpha = Math.max(alpha, standing)
      }
    }
    const candidates = level > 0 || checked ? moves : moves.filter(move => move.captured || move.promotion)
    for (const move of ordered(candidates)) {
      const value = visit(move, () => -negamax(level - 1, -beta, -alpha, ply + 1, level <= 0 ? quiet - 1 : quiet))
      if (value >= beta) return value
      alpha = Math.max(alpha, value)
    }
    return alpha
  }
  let best = { move: wire(roots[0]), score: evaluate(game) }
  for (let level = 1; level <= depth; level++) {
    try {
      let alpha = -Infinity
      const ranked = roots.map(move => {
        const value = visit(move, () => -negamax(level - 1, -Infinity, variety > 1 || aggression ? Infinity : -alpha, 1, 3))
        alpha = Math.max(alpha, value)
        return { move, value }
      }).sort((a, b) => b.value - a.value)
      const candidates = [...ranked].sort((a, b) => (b.value + (b.move.captured ? aggression : 0)) - (a.value + (a.move.captured ? aggression : 0)))
      const chosen = candidates[Math.floor(Math.random() * Math.min(variety, candidates.length))]
      best = { move: wire(chosen.move), score: sign * ranked[0].value }
      roots.sort((a, b) => Number(b.lan === ranked[0].move.lan) - Number(a.lan === ranked[0].move.lan))
      if (Math.abs(best.score) > MATE - 100) break
    } catch (error) {
      if (error !== interrupted) throw error
      break
    }
  }
  return best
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
