'use client'
import { Bot as BotIcon, ChevronLeft, ChevronRight, Clock3, Play, ScanLine, Shuffle, UsersRound } from 'lucide-react'
import { bots } from '@/engine/bots'
import { presets } from '@/utils/clock'
import type { Setup } from '@/store/game'
import { Avatar } from '@/components/player/Avatar'
import { Piece } from '@/components/pieces/Piece'

export function SetupPanel({ setup, update, start }: { setup: Setup; update: (setup: Setup) => void; start: () => void }) {
  const index = bots.findIndex(bot => bot.name === setup.bot.name)
  const changeBot = (direction: number) => update({ ...setup, bot: bots[(index + direction + bots.length) % bots.length] })
  return <div className="panel-body setup-body">
    <div className="panel-heading"><h2>New game</h2><p>Set up your next match.</p></div>
    <div className="field">
      <span className="field-label" id="mode-label">Game mode</span>
      <div className="choice-grid three" role="group" aria-labelledby="mode-label">
        {([{ mode: 'bot', label: 'Vs Bot', Icon: BotIcon }, { mode: 'local', label: 'Pass & Play', Icon: UsersRound }, { mode: 'analysis', label: 'Analysis', Icon: ScanLine }] as const).map(({ mode, label, Icon }) =>
          <button key={mode} className="mode-choice" aria-pressed={setup.mode === mode} onClick={() => update({ ...setup, mode })}><Icon size={18} />{label}</button>)}
      </div>
    </div>
    {setup.mode === 'bot' && <div className="field">
      <span className="field-label">Opponent</span>
      <div className="bot-card">
        <Avatar bot={setup.bot} />
        <div className="bot-info"><div>{setup.bot.name} <span className="rating">{setup.bot.rating}</span></div><small>{setup.bot.style}</small></div>
        <button className="icon-button compact" title="Previous bot" aria-label="Previous bot" onClick={() => changeBot(-1)}><ChevronLeft size={17} /></button>
        <button className="icon-button compact" title="Next bot" aria-label="Next bot" onClick={() => changeBot(1)}><ChevronRight size={17} /></button>
      </div>
    </div>}
    {setup.mode !== 'analysis' && <div className="field">
      <span className="field-label" id="time-label"><Clock3 size={15} /> Time control</span>
      <div className="choice-grid time-grid" role="group" aria-labelledby="time-label">
        {presets.map(preset => <button key={preset.label} className={preset.base ? '' : 'untimed-choice'} aria-pressed={setup.preset === preset} onClick={() => update({ ...setup, preset })}>
          <strong>{preset.label}</strong>{preset.base > 0 && <small>{preset.detail}</small>}
        </button>)}
      </div>
    </div>}
    <div className="field">
      <span className="field-label" id="side-label">{setup.mode === 'bot' ? 'Play as' : 'Board orientation'}</span>
      <div className="choice-grid three" role="group" aria-labelledby="side-label">
        {([{ value: 'w', label: 'White' }, { value: 'random', label: 'Random' }, { value: 'b', label: 'Black' }] as const).map(({ value, label }) =>
          <button key={value} className="side-choice" aria-pressed={setup.side === value} onClick={() => update({ ...setup, side: value })}>
            {value === 'random' ? <Shuffle size={15} /> : <Piece type="k" color={value} mini />}{label}
          </button>)}
      </div>
    </div>
    <button className="primary-button start-button" onClick={start}><Play size={17} fill="currentColor" />{setup.mode === 'analysis' ? 'Start analysis' : 'Start game'}</button>
  </div>
}
