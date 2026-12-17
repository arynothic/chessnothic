'use client'
import { usePreferences } from '@/store/preferences'
import { boardThemes, type BoardTheme } from '@/utils/themes'
import { Piece, pieceThemes, type PieceTheme } from '@/components/pieces/Piece'

export function SettingsPanel() {
  const settings = usePreferences()
  return <div className="panel-body settings-body">
    <div className="panel-heading"><h2>Settings</h2><p>Customize your board and playing experience.</p></div>
    <div className="field"><span className="field-label" id="theme-label">Board theme</span>
      <div className="choice-grid two" role="group" aria-labelledby="theme-label">{(Object.keys(boardThemes) as BoardTheme[]).map(key => <button key={key} aria-pressed={settings.theme === key} onClick={() => settings.update({ theme: key })}>
        <span className="theme-swatch" aria-hidden="true">{[0, 1, 1, 0].map((cell, index) => <i key={index} style={{ background: cell ? boardThemes[key].dark : boardThemes[key].light }} />)}</span>{boardThemes[key].name}
      </button>)}</div>
    </div>
    <div className="field"><span className="field-label" id="piece-label">Piece style</span>
      <div className="choice-grid two" role="group" aria-labelledby="piece-label">{(Object.keys(pieceThemes) as PieceTheme[]).map(key => <button key={key} aria-pressed={settings.pieces === key} onClick={() => settings.update({ pieces: key })}>
        <span className="piece-preview"><Piece type="n" color="w" theme={key} /><Piece type="n" color="b" theme={key} /></span>{pieceThemes[key]}
      </button>)}</div>
    </div>
    {([{ key: 'sound', label: 'Game sounds' }, { key: 'coordinates', label: 'Board coordinates' }, { key: 'evaluation', label: 'Evaluation bar' }] as const).map(({ key, label }) => <label className="toggle-row" key={key}>{label}<input type="checkbox" role="switch" checked={settings[key]} onChange={event => settings.update({ [key]: event.target.checked })} /></label>)}
    <button className="secondary-button" onClick={settings.reset}>Reset preferences</button>
  </div>
}
