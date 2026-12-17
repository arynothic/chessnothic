'use client'
import { create } from 'zustand'
import type { Square } from 'chess.js'

export interface Annotation { from: Square; to: Square; color: string }
interface Sketch {
  marks: Annotation[]
  draft: Annotation | null
  preview: (draft: Annotation | null) => void
  toggle: (mark: Annotation) => void
  clear: () => void
}
export const useAnnotations = create<Sketch>(set => ({
  marks: [],
  draft: null,
  preview: draft => set({ draft }),
  toggle: mark => set(({ marks }) => ({
    draft: null,
    marks: marks.some(other => other.from === mark.from && other.to === mark.to && other.color === mark.color)
      ? marks.filter(other => other.from !== mark.from || other.to !== mark.to || other.color !== mark.color)
      : [...marks.filter(other => other.from !== mark.from || other.to !== mark.to), mark],
  })),
  clear: () => set(state => state.marks.length || state.draft ? { marks: [], draft: null } : state),
}))
