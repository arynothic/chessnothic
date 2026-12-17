'use client'
import { useEffect, useState } from 'react'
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
    function tick() {
      const current = Date.now()
      setNow(current)
      const left = timeLeft(clock, color, turn, current)
      const second = Math.ceil(left / 1000)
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
  return <span className={`chess-clock ${active ? 'clock-active' : ''} ${clock.preset.base && time < 20000 ? 'low-clock' : ''} ${clock.preset.base && time < 10000 ? 'critical-clock' : ''}`} aria-label={`${color === 'w' ? 'White' : 'Black'} clock`}>
    <Clock3 size={16} aria-hidden="true" /><span>{clock.preset.base ? formatTime(time) : '∞'}</span>
  </span>
}
