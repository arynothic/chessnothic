'use client'
import type { CSSProperties } from 'react'
import { usePreferences, type AnimationSpeed, type SoundPackPreference } from '@/store/preferences'
import { boardThemes, type BoardTheme } from '@/utils/themes'
import { playSound, soundPacks, unlockAudio } from '@/utils/sound'
import { Piece, pieceThemes, type PieceTheme } from '@/components/pieces/Piece'

const packChoices: SoundPackPreference[] = ['wood', 'glass', 'classic']
const speeds: { key: AnimationSpeed; label: string }[] = [
  { key: 'instant', label: 'Off' },
  { key: 'fast', label: 'Fast' },
  { key: 'normal', label: 'Normal' },
  { key: 'slow', label: 'Slow' },
]

export function SettingsPanel() {
  const settings = usePreferences()
  function choosePack(soundPack: SoundPackPreference) {
    settings.update({ soundPack })
    if (settings.sound) {
      unlockAudio()
      playSound('move', { pack: soundPack })
    }
  }
  return <div className="panel-body settings-body">
    <div className="panel-heading"><h2>Settings</h2><p>Saved in this browser.</p></div>
    <div className="field"><span className="field-label" id="theme-label">Board theme</span>
      <div className="choice-grid three" role="group" aria-labelledby="theme-label">{(Object.keys(boardThemes) as BoardTheme[]).map(key => <button key={key} className="theme-choice" aria-pressed={settings.theme === key} onClick={() => settings.update({ theme: key })}>
        <span className="theme-swatch" aria-hidden="true">{[0, 1, 0, 1, 1, 0, 1, 0].map((cell, index) => <i key={index} style={{ background: cell ? boardThemes[key].dark : boardThemes[key].light }} />)}</span>{boardThemes[key].name}
      </button>)}</div>
    </div>
    <div className="field"><span className="field-label" id="piece-label">Piece style</span>
      <div className="choice-grid two" role="group" aria-labelledby="piece-label">{(Object.keys(pieceThemes) as PieceTheme[]).map(key => <button key={key} className="piece-choice" aria-pressed={settings.pieces === key} onClick={() => settings.update({ pieces: key })}>
        <span className="piece-preview" aria-hidden="true"><i style={{ background: boardThemes[settings.theme].dark }}><Piece type="n" color="w" theme={key} /></i><i style={{ background: boardThemes[settings.theme].light }}><Piece type="q" color="b" theme={key} /></i></span>{pieceThemes[key]}
      </button>)}</div>
    </div>
    <div className="field"><span className="field-label" id="sound-pack-label">Sound pack</span>
      <div className="segmented" role="group" aria-labelledby="sound-pack-label" style={{ '--count': packChoices.length, '--index': packChoices.indexOf(settings.soundPack) } as CSSProperties}>
        {packChoices.map(key => <button key={key} aria-pressed={settings.soundPack === key} onClick={() => choosePack(key)}>{soundPacks[key]}</button>)}
      </div>
    </div>
    <div className="field"><span className="field-label" id="speed-label">Animation speed</span>
      <div className="segmented" role="group" aria-labelledby="speed-label" style={{ '--count': speeds.length, '--index': speeds.findIndex(({ key }) => key === settings.animationSpeed) } as CSSProperties}>
        {speeds.map(({ key, label }) => <button key={key} aria-pressed={settings.animationSpeed === key} onClick={() => settings.update({ animationSpeed: key })}>{label}</button>)}
      </div>
    </div>
    <div className="toggle-group">{([
      { key: 'sound', label: 'Game sounds' },
      { key: 'coordinates', label: 'Board coordinates' },
      { key: 'evaluation', label: 'Evaluation bar' },
      { key: 'showLegalMoves', label: 'Show legal moves' },
      { key: 'autoQueen', label: 'Auto-promote to queen' },
      { key: 'premoveEnabled', label: 'Allow premoves' },
      { key: 'confirmResign', label: 'Confirm resignation' },
    ] as const).map(({ key, label }) => <label className="toggle-row" key={key}>{label}<input type="checkbox" role="switch" checked={settings[key]} onChange={event => settings.update({ [key]: event.target.checked })} /></label>)}</div>
    <button className="secondary-button" onClick={settings.reset}>Reset preferences</button>
  </div>
}
