'use client'
import type { CSSProperties } from 'react'
import { Bot as BotIcon, Play, ScanLine, Shuffle, UsersRound } from 'lucide-react'
import { bots } from '@/engine/bots'
import { presets } from '@/utils/clock'
import type { Setup } from '@/store/game'
import { Avatar } from '@/components/player/Avatar'
import { Piece } from '@/components/pieces/Piece'

const modes = [{ mode: 'bot', label: 'Vs Bot', Icon: BotIcon }, { mode: 'local', label: 'Pass & Play', Icon: UsersRound }, { mode: 'analysis', label: 'Analysis', Icon: ScanLine }] as const
const sides = [{ value: 'w', label: 'White' }, { value: 'random', label: 'Random' }, { value: 'b', label: 'Black' }] as const

export function SetupPanel({ setup, update, start }: { setup: Setup; update: (setup: Setup) => void; start: () => void }) {
  const level = Math.ceil((bots.findIndex(bot => bot.name === setup.bot.name) + 1) / bots.length * 5)
  return <div className="panel-body setup-body">
    <div className="panel-heading"><h2>New game</h2></div>
    <div className="field">
      <span className="field-label" id="mode-label">Game mode</span>
      <div className="segmented" role="group" aria-labelledby="mode-label" style={{ '--count': 3, '--index': modes.findIndex(({ mode }) => mode === setup.mode) } as CSSProperties}>
        {modes.map(({ mode, label, Icon }) =>
          <button key={mode} aria-pressed={setup.mode === mode} onClick={() => update({ ...setup, mode })}><Icon size={16} />{label}</button>)}
      </div>
    </div>
    {setup.mode === 'bot' && <div className="field">
      <span className="field-label" id="bot-label">Opponent</span>
      <div className="bot-picker" role="group" aria-labelledby="bot-label" style={{ '--avatar-color': setup.bot.color } as CSSProperties}>
        <div className="bot-cards">
          {bots.map(bot => <button key={bot.name} className="bot-card" style={{ '--avatar-color': bot.color } as CSSProperties} aria-label={`${bot.name}, rated ${bot.rating}. ${bot.style}`}
            aria-pressed={bot.name === setup.bot.name} onClick={() => update({ ...setup, bot })}>
            <Avatar bot={bot} /><strong>{bot.name}</strong><span className="rating">{bot.rating}</span>
          </button>)}
        </div>
        <div className="bot-summary"><span>{setup.bot.style}</span>
          <span className="difficulty" role="img" aria-label={`Difficulty ${level} of 5`}>{[1, 2, 3, 4, 5].map(step => <i key={step} data-on={step <= level} />)}</span>
        </div>
      </div>
    </div>}
    {setup.mode !== 'analysis' && <div className="field">
      <span className="field-label" id="time-label">Time control</span>
      <div className="choice-grid time-grid" role="group" aria-labelledby="time-label">
        {presets.map(preset => <button key={preset.label} className={preset.base ? '' : 'untimed-choice'} aria-pressed={setup.preset === preset} onClick={() => update({ ...setup, preset })}>
          <strong>{preset.label}</strong>{preset.base > 0 && <small>{preset.detail}</small>}
        </button>)}
      </div>
    </div>}
    <div className="field">
      <span className="field-label" id="side-label">{setup.mode === 'bot' ? 'Play as' : 'Board orientation'}</span>
      <div className="segmented" role="group" aria-labelledby="side-label" style={{ '--count': 3, '--index': sides.findIndex(({ value }) => value === setup.side) } as CSSProperties}>
        {sides.map(({ value, label }) =>
          <button key={value} aria-pressed={setup.side === value} onClick={() => update({ ...setup, side: value })}>
            {value === 'random' ? <Shuffle size={15} /> : <Piece type="k" color={value} mini />}{label}
          </button>)}
      </div>
    </div>
    <button className="primary-button start-button" onClick={start}><Play size={17} fill="currentColor" />{setup.mode === 'analysis' ? 'Start analysis' : 'Start game'}</button>
  </div>
}
