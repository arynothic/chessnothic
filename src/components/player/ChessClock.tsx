'use client'
import { useEffect, useState, type CSSProperties } from 'react'
import type { Color } from 'chess.js'
import { Clock3 } from 'lucide-react'
import { useGame } from '@/store/game'
import { usePreferences } from '@/store/preferences'
import { formatTime, timeLeft } from '@/utils/clock'
import { playSound } from '@/utils/sound'

export function ChessClock({ color }: { color: Color }) {
  const { clock, clockHistory, cursor, history, game, result, end } = useGame()
  const sound = usePreferences(state => state.sound)
  const [now, setNow] = useState(0)
  const turn = game.turn()
  const running = clock.since !== null && !result && turn === color
  useEffect(() => {
    if (!running) return
    let last = Math.ceil(clock.remaining[color] / 1000)
    let warnLow = clock.preset.base >= 20 && clock.remaining[color] >= 20000
    function tick() {
      const current = Date.now()
      setNow(current)
      const left = timeLeft(clock, color, turn, current)
      const second = Math.ceil(left / 1000)
      if (warnLow && left > 0 && left < 20000) {
        warnLow = false
        if (sound) playSound('lowTime')
      }
      if (second > 0 && second <= 10 && second < last && sound) playSound('tick')
      last = second
      if (!left) end('Timeout')
    }
    const frame = window.setInterval(tick, 50)
    return () => window.clearInterval(frame)
  }, [clock, color, end, running, sound, turn])
  const live = cursor === history.length
  const time = live ? timeLeft(clock, color, turn, now) : (clockHistory[cursor]?.remaining[color] ?? clock.remaining[color])
  const active = live && !result && turn === color
  const timed = clock.preset.base > 0
  const urgency = !timed || time >= 20000 ? '' : time < 10000 ? 'low-clock critical-clock' : 'low-clock'
  return <span role="timer" className={`chess-clock ${active ? 'clock-active' : ''} ${urgency}`} aria-label={`${color === 'w' ? 'White' : 'Black'} clock, ${timed ? formatTime(time) : 'untimed'}`}
    style={{ '--time-left': timed ? Math.min(1, time / (clock.preset.base * 1000)) : 1 } as CSSProperties}>
    <Clock3 size={15} strokeWidth={2.2} aria-hidden="true" /><span className="clock-digits">{timed ? formatTime(time) : '∞'}</span>
  </span>
}
