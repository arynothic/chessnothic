import { describe, expect, test } from 'bun:test'
import { advanceClock, createClock, formatTime, presets, restoreClock, timeLeft } from './clock'

describe('chess clock', () => {
  test('counts down only for the active color and adds Fischer increment on a legal move', () => {
    const initial = createClock(presets[2])
    const clock = advanceClock(initial, 'w', 1000)
    expect(clock.remaining.w).toBe(182000)
    expect(timeLeft(clock, 'b', 'b', 2750)).toBe(178250)
    expect(timeLeft(clock, 'w', 'b', 2750)).toBe(182000)
    expect(advanceClock(clock, 'b', 2750).remaining.b).toBe(180250)
  })
  test('clamps timeout without awarding an increment and leaves unlimited games untimed', () => {
    const clock = { ...createClock(presets[2]), since: 1000 }
    expect(timeLeft(clock, 'w', 'w', 200000)).toBe(0)
    expect(advanceClock(clock, 'w', 200000).remaining.w).toBe(0)
    const unlimited = createClock(presets[6])
    expect(advanceClock(unlimited, 'w', 1000)).toBe(unlimited)
  })
  test('formats whole seconds and tenths on a stable time boundary', () => {
    expect(formatTime(600000)).toBe('10:00')
    expect(formatTime(20000)).toBe('0:20')
    expect(formatTime(19950)).toBe('0:19.9')
    expect(formatTime(0)).toBe('0:00.0')
  })
  test('never goes below zero or gains time from a clock that moves backwards', () => {
    const clock = { ...createClock(presets[0]), since: 5000 }
    expect(timeLeft(clock, 'w', 'w', 4000)).toBe(60000)
    expect(timeLeft({ ...clock, remaining: { w: -50, b: NaN } }, 'w', 'w', 6000)).toBe(0)
    expect(timeLeft({ ...clock, remaining: { w: -50, b: NaN } }, 'b', 'w', 6000)).toBe(0)
    expect(formatTime(-1)).toBe('0:00.0')
    expect(formatTime(NaN)).toBe('0:00.0')
  })
  test('awards the increment on the last millisecond and not at zero', () => {
    const clock = { ...createClock(presets[2]), since: 0 }
    expect(advanceClock(clock, 'w', 179999).remaining.w).toBe(2001)
    expect(advanceClock(clock, 'w', 180000).remaining.w).toBe(0)
  })
  test('rewinds to a snapshot and restarts from the current moment', () => {
    const start = createClock(presets[2])
    const first = advanceClock(start, 'w', 1000)
    const second = advanceClock(first, 'b', 9000)
    const rewound = restoreClock(second, { ...first, since: null }, true, 20000)
    expect(rewound.remaining).toEqual(first.remaining)
    expect(rewound.since).toBe(20000)
    expect(restoreClock(second, undefined, false, 20000)).toMatchObject({ remaining: second.remaining, since: null })
    const untimed = createClock(presets[6])
    expect(restoreClock(untimed, start, true, 1)).toBe(untimed)
  })
})
