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
  const active = cursor === history.length && !result && game.turn() === color
  const thinking = bot && active
  return <div className={`player-bar ${active ? 'on-move' : ''}`}>
    <Avatar bot={bot} analysis={setup.mode === 'analysis'} />
    <div className="player-info">
      <div className="player-name"><span className="player-label">{name}</span>{bot && <span className="rating">{bot.rating}</span>}</div>
      <div className="player-detail">
        {thinking ? <span className="thinking">Thinking<i /><i /><i /></span> : <span>{bot ? 'Computer' : setup.mode === 'bot' ? `Playing ${label.toLowerCase()}` : active ? 'To move' : ''}</span>}
        <CapturedPieces color={color} history={history.slice(0, cursor)} />
      </div>
    </div>
    <ChessClock color={color} />
  </div>
}
