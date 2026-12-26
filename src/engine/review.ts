import { Board, toOf, uci, EN_PASSANT } from './board'
import { type GameReview, type PlyFacts, reviewFacts } from './classify'
import { bookMoves } from './openingBook'
import { BLACK, PAWN, exchange } from './pieces'
import { type EngineMove, type SearchResult, analyse } from './search'
import type { TranspositionTable } from './tt'

/** Material the opponent can win right after `move`, minus what the move itself captured. */
export function sacrificed(board: Board, move: number) {
  const gain = move & EN_PASSANT ? exchange[PAWN] : exchange[board.squares[toOf(move)] & 7]
  if (move >> 14 & 7 || !board.make(move)) return 0
  const loss = Math.max(0, ...board.legalMoves().filter(reply => board.isCapture(reply)).map(reply => board.see(reply)))
  board.unmake(move)
  return loss - gain
}

export interface ReviewOptions { depth: number; budget: number; slice?: number; table?: TranspositionTable }

/**
 * Analyses every position of a game. Yields null when a time slice ends and the finished
 * fraction after each position. Working backwards lets each search reuse what the table
 * already knows about the moves that followed, which keeps neighbouring scores consistent.
 */
export function* reviewGame(fen: string, played: readonly EngineMove[], options: ReviewOptions): Generator<number | null, GameReview & { score: number }> {
  const board = new Board(fen)
  const moves: number[] = []
  const known: boolean[] = []
  for (const wanted of played) {
    const move = board.find(wanted)
    if (!move) throw new Error(`Illegal move ${wanted.from}${wanted.to}`)
    known.push((known.at(-1) ?? true) && bookMoves(board).some(entry => entry.move === move))
    moves.push(move)
    board.make(move)
  }
  const results: SearchResult[] = []
  const facts: PlyFacts[] = []
  for (let ply = moves.length; ply >= 0; ply--) {
    if (ply < moves.length) board.unmake(moves[ply])
    const search = analyse(board, { ...options, multiPv: 2 })
    for (;;) {
      const step = search.next()
      if (step.done) { results[ply] = step.value; break }
      if (step.value === null) yield null
    }
    if (ply < moves.length) {
      const move = moves[ply], san = board.san(move)
      const { score, lines } = results[ply]
      // A game can only continue past a drawn position when it was imported that way.
      const top = lines?.[0] ?? { bestMove: played[ply], uci: uci(move), san: [san] }
      facts[ply] = {
        color: board.side === BLACK ? 'b' : 'w', san, uci: uci(move),
        scoreBefore: score, scoreAfter: results[ply + 1].score,
        bestMove: top.bestMove, bestUci: top.uci, bestSan: top.san[0], pv: top.san,
        secondScore: lines?.[1]?.score ?? null, inBook: known[ply], sacrificed: sacrificed(board, move),
        recapture: ply > 0 && toOf(moves[ply - 1]) === toOf(move) && board.isCapture(move),
      }
    }
    yield (moves.length - ply + 1) / (moves.length + 1)
  }
  const scores = results.map(result => result.score)
  return { ...reviewFacts(facts, scores), score: scores[scores.length - 1] }
}
