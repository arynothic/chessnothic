import type { EngineMove } from './search'

export type EngineTask = {
  kind: 'play' | 'eval' | 'review'
  fen: string
  moves: EngineMove[]
  depth: number
  budget: number
  variety?: number
  aggression?: number
}
export type EngineMessage = { id: number; task: EngineTask }
export type EngineReply = {
  id: number
  score: number
  move: EngineMove | null
  accuracy?: { w: number | null; b: number | null }
}
