'use client'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PieceTheme } from '@/components/pieces/Piece'
import type { BoardTheme } from '@/utils/themes'

interface Preferences {
  theme: BoardTheme
  pieces: PieceTheme
  sound: boolean
  coordinates: boolean
  evaluation: boolean
}
interface Settings extends Preferences {
  update: (preferences: Partial<Preferences>) => void
  reset: () => void
}
const defaults: Preferences = { theme: 'graphite', pieces: 'classic', sound: true, coordinates: true, evaluation: true }
export const usePreferences = create<Settings>()(persist(
  set => ({ ...defaults, update: preferences => set(preferences), reset: () => set(defaults) }),
  { name: 'chessnothic-settings', skipHydration: true },
))
