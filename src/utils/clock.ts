import type { Color } from 'chess.js'
export const presets = [
  { label: '1 min', detail: 'Bullet', base: 60, bonus: 0 },
  { label: '3 min', detail: 'Blitz', base: 180, bonus: 0 },
  { label: '3 | 2', detail: 'Blitz', base: 180, bonus: 2 },
  { label: '5 min', detail: 'Blitz', base: 300, bonus: 0 },
  { label: '10 min', detail: 'Rapid', base: 600, bonus: 0 },
  { label: '15 | 10', detail: 'Rapid', base: 900, bonus: 10 },
  { label: 'Unlimited', detail: 'Untimed', base: 0, bonus: 0 },
] as const
export type Preset = (typeof presets)[number]
export interface ClockState { remaining: Record<Color, number>; since: number | null; preset: Preset }
export function createClock(preset: Preset): ClockState {
  return { remaining: { w: preset.base * 1000, b: preset.base * 1000 }, since: null, preset }
}
const safe = (ms: number) => Number.isFinite(ms) ? Math.max(0, ms) : 0
export function timeLeft(clock: ClockState, color: Color, turn: Color, now: number) {
  return safe(safe(clock.remaining[color]) - (color === turn && clock.since !== null ? safe(now - clock.since) : 0))
}
export function advanceClock(clock: ClockState, turn: Color, now: number): ClockState {
  if (!clock.preset.base) return clock
  const left = timeLeft(clock, turn, turn, now)
  return { ...clock, remaining: { ...clock.remaining, [turn]: left > 0 ? left + safe(clock.preset.bonus) * 1000 : 0 }, since: now }
}
/** Rewinds to an earlier clock snapshot, keeping the current times if that snapshot is missing. */
export function restoreClock(clock: ClockState, snapshot: ClockState | undefined, running: boolean, now: number): ClockState {
  if (!clock.preset.base) return clock
  const { remaining } = snapshot ?? clock
  return { ...clock, remaining: { w: safe(remaining.w), b: safe(remaining.b) }, since: running ? now : null }
}
export function formatTime(time: number) {
  const ms = safe(time)
  const seconds = Math.ceil(ms / 1000)
  const whole = ms < 20000 ? Math.floor(ms / 1000) : seconds
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}${ms < 20000 ? '.' + Math.floor(ms % 1000 / 100) : ''}`
}
