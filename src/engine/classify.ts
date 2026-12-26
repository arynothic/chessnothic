import type { EngineMove } from './search'

export const labels = ['brilliant', 'great', 'book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder'] as const
export type MoveLabel = (typeof labels)[number]
type Side = 'w' | 'b'

/** What the engine learned about one played move. All scores are centipawns from White's side. */
export interface PlyFacts {
  color: Side
  san: string
  uci: string
  scoreBefore: number
  scoreAfter: number
  bestMove: EngineMove
  bestUci: string
  bestSan: string
  /** Best continuation from the position before the move, in SAN. */
  pv: string[]
  /** Score of the second-best move, or null when only one move was legal. */
  secondScore: number | null
  inBook: boolean
  /** Net centipawns of material the opponent can win at once; positive for a sacrifice. */
  sacrificed: number
  /** The move takes back on the square where the opponent just captured. */
  recapture: boolean
}
export interface MoveClassification {
  /** Cursor position after the move: 1 is the game's first move. */
  ply: number
  color: Side
  san: string
  uci: string
  label: MoveLabel
  scoreBefore: number
  scoreAfter: number
  /** Winning chances given up by the mover, in percentage points. */
  winDrop: number
  bestMove: EngineMove
  bestSan: string
  pv: string[]
  explanation: string
}
export interface EvalPoint { ply: number; score: number; winPct: number }
export type LabelCounts = Record<MoveLabel, number>
export interface GameReview {
  accuracy: { w: number | null; b: number | null }
  evalSeries: EvalPoint[]
  classifications: MoveClassification[]
  counts: { w: LabelCounts; b: LabelCounts }
  /** Plies worth stepping through, in game order. */
  keyMoments: number[]
}

/** White's expected result in percent. Forced mates saturate at 0 and 100. */
export function winProbability(score: number) {
  return 100 / (1 + Math.exp(-.00368208 * score))
}
const chance = (score: number, color: Side) => color === 'w' ? winProbability(score) : 100 - winProbability(score)

const MISTAKE = 10
const BLUNDER = 20
/** A gap this wide to the second-best move makes the best one critical. */
const CRITICAL = 15
const SACRIFICE = 150
const reasonable = (win: number) => win >= 40

/** Labels one move. `gift` is the winning chance the opponent's previous move gave away. */
export function classifyMove(facts: PlyFacts, gift = 0): { label: MoveLabel; winDrop: number } {
  const { color, uci, bestUci, secondScore } = facts
  const before = chance(facts.scoreBefore, color)
  const after = chance(facts.scoreAfter, color)
  const best = uci === bestUci
  // Searching one ply deeper can shift the score even after the engine's own choice.
  const winDrop = best ? 0 : Math.max(0, before - after)
  if (facts.inBook) return { label: 'book', winDrop }
  const second = secondScore === null ? null : chance(secondScore, color)
  if (second !== null && (best || winDrop <= 2)) {
    const won = second >= 95
    if (facts.sacrificed >= SACRIFICE && after >= 45 && !won) return { label: 'brilliant', winDrop }
    if (best && before - second >= CRITICAL && reasonable(after) && !facts.recapture) return { label: 'great', winDrop }
  }
  if (best) return { label: 'best', winDrop }
  // A miss returns the opponent's gift; ending up worse than before it is a real error.
  if (gift >= MISTAKE && winDrop >= MISTAKE && after >= before - gift - 5) return { label: 'miss', winDrop }
  if (winDrop >= BLUNDER) return { label: 'blunder', winDrop }
  if (winDrop >= MISTAKE) return { label: 'mistake', winDrop }
  if (winDrop >= 5) return { label: 'inaccuracy', winDrop }
  return { label: winDrop >= 2 ? 'good' : 'excellent', winDrop }
}

function explain(label: MoveLabel, { san, bestSan, scoreBefore, scoreAfter, color }: PlyFacts, winDrop: number) {
  const sign = color === 'w' ? 1 : -1
  const mating = sign * scoreBefore > 29000, mated = sign * scoreAfter < -29000
  const cost = `about ${Math.round(winDrop)}% in winning chances`
  switch (label) {
    case 'book': return `${san} is a known opening move.`
    case 'brilliant': return `${san} gives up material for a strong position.`
    case 'great': return `${san} is the only move that keeps the position on track.`
    case 'best': return `${san} is the engine’s top choice.`
    case 'excellent': return `${san} is nearly as strong as ${bestSan}.`
    case 'good': return `${san} is solid. ${bestSan} was slightly better.`
    case 'miss': return mating ? `${san} misses a forced mate starting with ${bestSan}.` : `${san} misses the chance to punish the last move. ${bestSan} was stronger.`
    default:
      if (mated) return `${san} allows a forced mate. ${bestSan} was better.`
      if (mating) return `${san} lets a forced mate slip. ${bestSan} was winning.`
      return `${san} costs ${cost}. ${bestSan} was better.`
  }
}

export const moveAccuracy = (winDrop: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-.04354 * winDrop) - 3.1669))
/** Averages the arithmetic and harmonic means, so a few bad moves weigh more than they would alone. */
function gameAccuracy(drops: number[]) {
  if (!drops.length) return null
  const values = drops.map(drop => Math.max(5, moveAccuracy(drop)))
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  const harmonic = values.length / values.reduce((sum, value) => sum + 1 / value, 0)
  return Math.round((mean + harmonic) / 2)
}
const emptyCounts = () => Object.fromEntries(labels.map(label => [label, 0])) as LabelCounts

/** Turns per-move engine facts into a full review. `scores` holds one entry per position. */
export function reviewFacts(facts: PlyFacts[], scores: number[]): GameReview {
  const counts = { w: emptyCounts(), b: emptyCounts() }
  let gift = 0
  const classifications = facts.map((fact, index): MoveClassification => {
    const { label, winDrop } = classifyMove(fact, gift)
    gift = winDrop
    counts[fact.color][label]++
    const { color, san, uci, scoreBefore, scoreAfter, bestMove, bestSan, pv } = fact
    return { ply: index + 1, color, san, uci, label, scoreBefore, scoreAfter, winDrop: Math.round(winDrop * 10) / 10, bestMove, bestSan, pv, explanation: explain(label, fact, winDrop) }
  })
  const drops = (color: Side) => classifications.filter(move => move.color === color).map(move => move.label === 'book' ? 0 : move.winDrop)
  const highlights: Partial<Record<MoveLabel, number>> = { brilliant: 40, great: 15, blunder: 10, miss: 10, mistake: 0 }
  const keyMoments = classifications.filter(move => move.label in highlights)
    .sort((a, b) => b.winDrop + (highlights[b.label] ?? 0) - a.winDrop - (highlights[a.label] ?? 0))
    .slice(0, 10).map(move => move.ply).sort((a, b) => a - b)
  return {
    accuracy: { w: gameAccuracy(drops('w')), b: gameAccuracy(drops('b')) },
    evalSeries: scores.map((score, ply) => ({ ply, score, winPct: Math.round(winProbability(score) * 10) / 10 })),
    classifications, counts, keyMoments,
  }
}
