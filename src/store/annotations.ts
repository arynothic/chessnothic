'use client'
import { create } from 'zustand'
import type { Square } from 'chess.js'

export interface Annotation { from: Square; to: Square; color: string }
export const annotationColors = { red: '#d04f47', green: '#4b994b', blue: '#477fc4', amber: '#d79532' }
export const annotationColor = (keys: { shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean }) =>
  annotationColors[keys.shiftKey ? 'green' : keys.altKey ? 'blue' : keys.ctrlKey ? 'amber' : 'red']

interface Sketch {
  marks: Annotation[]
  draft: Annotation | null
  past: Annotation[][]
  preview: (draft: Annotation | null) => void
  /** Adds a mark, recolors one with the same squares, or removes an identical one. */
  toggle: (mark: Annotation) => void
  /** Adds or recolors a mark and never removes one. */
  add: (mark: Annotation) => void
  undo: () => void
  clear: () => void
  /** Clears the board and the undo history when the position changes. */
  reset: () => void
}
const undoLimit = 50
const sameSquares = (a: Annotation, b: Annotation) => a.from === b.from && a.to === b.to
const identical = (a: Annotation, b: Annotation) => sameSquares(a, b) && a.color.toLowerCase() === b.color.toLowerCase()
const remember = ({ past, marks }: Sketch) => [...past, marks].slice(-undoLimit)
const place = (marks: Annotation[], mark: Annotation) => [...marks.filter(other => !sameSquares(other, mark)), mark]

export const useAnnotations = create<Sketch>(set => ({
  marks: [],
  draft: null,
  past: [],
  preview: draft => set({ draft }),
  toggle: mark => set(state => ({
    draft: null,
    past: remember(state),
    marks: state.marks.some(other => identical(other, mark)) ? state.marks.filter(other => !sameSquares(other, mark)) : place(state.marks, mark),
  })),
  add: mark => set(state => state.marks.some(other => identical(other, mark))
    ? { draft: null }
    : { draft: null, past: remember(state), marks: place(state.marks, mark) }),
  undo: () => set(state => state.past.length ? { draft: null, marks: state.past[state.past.length - 1], past: state.past.slice(0, -1) } : state),
  clear: () => set(state => state.marks.length ? { marks: [], draft: null, past: remember(state) } : state.draft ? { draft: null } : state),
  reset: () => set(state => state.marks.length || state.draft || state.past.length ? { marks: [], draft: null, past: [] } : state),
}))
