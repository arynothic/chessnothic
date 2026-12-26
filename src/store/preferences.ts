'use client'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PieceTheme } from '@/components/pieces/Piece'
import { boardThemes, type BoardTheme } from '@/utils/themes'
import { setSoundPack, type SoundPack } from '@/utils/sound'

export type SoundPackPreference = Exclude<SoundPack, 'silent'>
export type AnimationSpeed = 'instant' | 'fast' | 'normal' | 'slow'
export interface Preferences {
  theme: BoardTheme
  pieces: PieceTheme
  sound: boolean
  coordinates: boolean
  evaluation: boolean
  soundPack: SoundPackPreference
  autoQueen: boolean
  showLegalMoves: boolean
  animationSpeed: AnimationSpeed
  premoveEnabled: boolean
  confirmResign: boolean
}
interface Settings extends Preferences {
  update: (preferences: Partial<Preferences>) => void
  reset: () => void
}
export const defaultPreferences: Preferences = {
  theme: 'graphite', pieces: 'classic', sound: true, coordinates: true, evaluation: true,
  soundPack: 'wood', autoQueen: false, showLegalMoves: true, animationSpeed: 'normal', premoveEnabled: true, confirmResign: true,
}
const packs: unknown[] = ['wood', 'glass', 'classic'] satisfies SoundPackPreference[]
const speeds: unknown[] = ['instant', 'fast', 'normal', 'slow'] satisfies AnimationSpeed[]

/** Reads settings saved by any version, replacing missing or unusable values with defaults. */
export function restorePreferences(stored: unknown): Preferences {
  const saved = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<keyof Preferences, unknown>>
  const flag = (key: 'sound' | 'coordinates' | 'evaluation' | 'autoQueen' | 'showLegalMoves' | 'premoveEnabled' | 'confirmResign') => {
    const value = saved[key]
    return typeof value === 'boolean' ? value : defaultPreferences[key]
  }
  return {
    theme: typeof saved.theme === 'string' && Object.hasOwn(boardThemes, saved.theme) ? saved.theme as BoardTheme : defaultPreferences.theme,
    pieces: typeof saved.pieces === 'string' ? saved.pieces as PieceTheme : defaultPreferences.pieces,
    soundPack: packs.includes(saved.soundPack) ? saved.soundPack as SoundPackPreference : defaultPreferences.soundPack,
    animationSpeed: speeds.includes(saved.animationSpeed) ? saved.animationSpeed as AnimationSpeed : defaultPreferences.animationSpeed,
    sound: flag('sound'), coordinates: flag('coordinates'), evaluation: flag('evaluation'), autoQueen: flag('autoQueen'),
    showLegalMoves: flag('showLegalMoves'), premoveEnabled: flag('premoveEnabled'), confirmResign: flag('confirmResign'),
  }
}
export const usePreferences = create<Settings>()(persist(
  set => ({ ...defaultPreferences, update: preferences => set(preferences), reset: () => set(defaultPreferences) }),
  {
    name: 'chessnothic-settings', skipHydration: true, version: 1,
    migrate: stored => restorePreferences(stored),
    merge: (stored, current) => ({ ...current, ...restorePreferences(stored) }),
  },
))
usePreferences.subscribe(({ soundPack }) => setSoundPack(soundPack))
