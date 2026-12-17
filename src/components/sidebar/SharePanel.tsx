'use client'
import { useRef, useState } from 'react'
import { Clipboard, Download, Upload, X } from 'lucide-react'
import { useGame } from '@/store/game'
import { gameAt, readGame } from '@/utils/chess'
import { presets } from '@/utils/clock'

export function SharePanel({ loaded }: { loaded: () => void }) {
  const { game, start, history, cursor, result, setup, begin } = useGame()
  const [format, setFormat] = useState<'FEN' | 'PGN'>('FEN')
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const resultCode = result ? result.winner === 'w' ? '1-0' : result.winner === 'b' ? '0-1' : '1/2-1/2' : '*'
  const exportGame = gameAt(start, history, history.length)
  for (const [key, value] of Object.entries(game.getHeaders())) exportGame.setHeader(key, value)
  exportGame.setHeader('Result', result ? resultCode : game.getHeaders().Result ?? '*')
  const fen = history[cursor - 1]?.after ?? start
  const pgn = exportGame.pgn({ maxWidth: 80 })
  async function copy(label: string, value: string) {
    try { await navigator.clipboard.writeText(value); setNotice(`${label} copied.`) }
    catch { setNotice(`Clipboard unavailable. Select the ${label} below to copy it.`) }
  }
  function load() {
    try {
      const imported = readGame(input, format)
      begin({ ...setup, mode: 'analysis', preset: presets[6] }, imported)
      dialog.current?.close()
      loaded()
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Invalid position.') }
  }
  function download() {
    const href = URL.createObjectURL(new Blob([pgn], { type: 'application/x-chess-pgn' }))
    const link = document.createElement('a')
    link.href = href
    link.download = 'chessnothic.pgn'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(href), 1000)
  }
  return <div className="panel-body share-body">
    <div className="panel-heading"><h2>Share position</h2><p>Export your game or load a new position.</p></div>
    <label className="field"><span className="field-label">Current position · FEN</span><textarea readOnly rows={3} value={fen} onFocus={event => event.target.select()} /></label>
    <button className="secondary-button" onClick={() => void copy('FEN', fen)}><Clipboard size={16} /> Copy FEN</button>
    <label className="field"><span className="field-label">Full game · PGN</span><textarea readOnly rows={5} value={pgn} onFocus={event => event.target.select()} /></label>
    <div className="button-row"><button className="secondary-button" onClick={() => void copy('PGN', pgn)}><Clipboard size={16} /> Copy PGN</button><button className="secondary-button" onClick={download}><Download size={16} /> Download</button></div>
    <button className="primary-button" onClick={() => { setInput(''); setError(''); dialog.current?.showModal() }}><Upload size={16} /> Load FEN or PGN</button>
    <p className="notice" role="status">{notice}</p>
    <dialog ref={dialog} className="dialog">
      <div className="dialog-heading"><h2>Load a position</h2><button className="icon-button" aria-label="Close" onClick={() => dialog.current?.close()}><X size={19} /></button></div>
      <div className="choice-grid two">{(['FEN', 'PGN'] as const).map(type => <button key={type} aria-pressed={format === type} onClick={() => { setFormat(type); setError('') }}>{type}</button>)}</div>
      <label className="field"><span className="field-label">Paste {format}</span><textarea rows={6} value={input} onChange={event => { setInput(event.target.value); setError('') }} spellCheck={false} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" onClick={load}>Load into analysis</button>
    </dialog>
  </div>
}
