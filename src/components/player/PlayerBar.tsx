'use client'
import type { Color } from 'chess.js'
import { useGame } from '@/store/game'
import { Avatar } from './Avatar'
import { CapturedPieces } from './CapturedPieces'
import { ChessClock } from './ChessClock'

export function PlayerBar({ color }: { color: Color }) {
  const { setup, human, cursor, history, game, result } = useGame()
  const bot = setup.mode === 'bot' && color !== human ? setup.bot : undefined
  const label = color === 'w' ? 'White' : 'Black'
  const name = bot?.name ?? (setup.mode === 'bot' ? 'You' : setup.mode === 'local' ? `${label} player` : label)
  return <div className="player-bar">
    <Avatar bot={bot} analysis={setup.mode === 'analysis'} />
    <div className="player-info"><div className="player-name">{name} {bot && <span className="rating">{bot.rating}</span>}<CapturedPieces color={color} history={history.slice(0, cursor)} /></div>
      <div className="player-detail">{bot ? 'Computer' : setup.mode === 'bot' ? `Playing ${label.toLowerCase()}` : label}
        {bot && cursor === history.length && !result && game.turn() === color && <span className="thinking"> · Thinking…</span>}</div>
    </div>
    <ChessClock color={color} />
  </div>
}
