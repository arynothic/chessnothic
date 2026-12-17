'use client'
import { create } from 'zustand'
import type { EngineReply } from '@/engine/protocol'

interface AnalysisState {
  evaluation: { key: string; score: number } | null
  review: { key: string; score: number; accuracy: NonNullable<EngineReply['accuracy']> } | null
  error: boolean
}
export const useAnalysis = create<AnalysisState>(() => ({ evaluation: null, review: null, error: false }))
