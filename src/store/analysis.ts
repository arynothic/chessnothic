'use client'
import { create } from 'zustand'
import type { GameReview } from '@/engine/classify'
import type { EngineLine } from '@/engine/search'

interface AnalysisState {
  evaluation: { key: string; score: number; depth?: number } | null
  /** The detailed fields come from Game Review; see `engine/classify.ts`. */
  review: ({ key: string; score: number } & Pick<GameReview, 'accuracy'> & Partial<GameReview>) | null
  /** Best lines for the position on the board: up to three when studying, one during a live game. */
  pvLines: EngineLine[]
  /** An evaluation or bot move is being calculated. */
  thinking: boolean
  /** Finished fraction of the running review, or null. */
  reviewProgress: number | null
  error: boolean
}
export const useAnalysis = create<AnalysisState>(() => ({
  evaluation: null, review: null, pvLines: [], thinking: false, reviewProgress: null, error: false,
}))
