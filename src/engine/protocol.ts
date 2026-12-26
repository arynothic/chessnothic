import type { GameReview } from './classify'
import type { EngineLine, EngineMove } from './search'

export type EngineTask = {
  kind: 'play' | 'eval' | 'review'
  fen: string
  moves: EngineMove[]
  depth: number
  /** Search time in milliseconds; for reviews, per position. */
  budget: number
  variety?: number
  aggression?: number
  /** Candidate lines to report. */
  multiPv?: number
  /** Chance per move of playing a deliberately weaker one. */
  blunderRate?: number
  /** Plies from the start of the game during which book moves are played. */
  bookDepth?: number
  /** Opening names this bot favours. */
  openings?: readonly string[]
}
export type EngineMessage = { id: number; task: EngineTask }
export type EngineCancel = { id: number; cancel: true }
export type EngineReply = {
  id: number
  score: number
  move: EngineMove | null
  accuracy?: { w: number | null; b: number | null }
  /** Set on interim updates; the final reply omits it. */
  partial?: boolean
  depth?: number
  nodes?: number
  nps?: number
  lines?: EngineLine[]
  book?: boolean
  review?: GameReview
  /** Finished fraction of a review, 0 to 1. */
  progress?: number
  /** The task itself failed; the worker is still healthy. */
  error?: string
}
