'use client'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownUp, Bot, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, CircleHelp, Flag, Gamepad2,
  Keyboard, ListOrdered, ScanLine, Settings2, Share2, SlidersHorizontal, Trophy, Volume2, VolumeX, X,
} from 'lucide-react'
import { Chessboard } from './board/Chessboard'
import { EvalBar } from './board/EvalBar'
import { Piece } from './pieces/Piece'
import { PlayerBar } from './player/PlayerBar'
import { SetupPanel } from './sidebar/SetupPanel'
import { MoveList } from './sidebar/MoveList'
import { SharePanel } from './sidebar/SharePanel'
import { SettingsPanel } from './sidebar/SettingsPanel'
import { defaultSetup, useGame, type Setup } from '@/store/game'
import { useArchive } from '@/store/useArchive'
import { useAnalysis } from '@/store/analysis'
import { usePreferences } from '@/store/preferences'
import { useEngine } from '@/engine/useEngine'
import { evaluationLabel } from '@/engine/search'
import { gameAt, opposite, readGame } from '@/utils/chess'
import { unlockAudio } from '@/utils/sound'

type Tab = 'game' | 'moves' | 'share' | 'settings'
type View = 'play' | 'analysis' | 'bots' | 'settings'
const nav = [
  { key: 'play', label: 'Play', Icon: Gamepad2 },
  { key: 'analysis', label: 'Analysis', Icon: ScanLine },
  { key: 'bots', label: 'Bots', Icon: Bot },
  { key: 'settings', label: 'Settings', Icon: Settings2 },
] as const
const tabs = [{ key: 'game', label: 'Game', Icon: SlidersHorizontal }, { key: 'moves', label: 'Moves', Icon: ListOrdered }, { key: 'share', label: 'Share', Icon: Share2 }] as const

const analysisSetup: Setup = { ...defaultSetup, mode: 'analysis' }

export function Workspace({ title, initialFen, initialError }: { title: string; initialFen?: string; initialError: string }) {
  const game = useGame()
  const { sound, evaluation, update } = usePreferences()
  const analysis = useAnalysis()
  const archive = useArchive()
  const [setup, setSetup] = useState<Setup>(initialFen ? analysisSetup : defaultSetup)
  const [tab, setTab] = useState<Tab>(initialFen ? 'moves' : 'game')
  const [view, setView] = useState<View>(initialFen ? 'analysis' : 'play')
  const [loadError, setLoadError] = useState(initialError)
  const help = useRef<HTMLDialogElement>(null)
  const sidebar = useRef<HTMLElement>(null)
  useEngine()
  useEffect(() => { void usePreferences.persist.rehydrate() }, [])
  useEffect(() => {
    if (initialFen) useGame.getState().begin(analysisSetup, readGame(initialFen, 'FEN'))
  }, [initialFen])

  useEffect(() => {
    function handle(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || document.querySelector('dialog[open]')) return
      if (event.target instanceof HTMLElement && (event.target.matches('input, textarea, select') || event.target.isContentEditable)) return
      const { cursor, history, seek, flip } = useGame.getState()
      const actions: Record<string, () => void> = {
        ArrowLeft: () => seek(cursor - 1), ArrowRight: () => seek(cursor + 1),
        ArrowUp: () => seek(0), ArrowDown: () => seek(history.length),
        Home: () => seek(0), End: () => seek(history.length), f: flip, F: flip,
      }
      if (actions[event.key]) { event.preventDefault(); actions[event.key]() }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])
  function showPanel() {
    if (window.matchMedia('(max-width: 800px)').matches) sidebar.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  function choose(next: View) {
    setView(next)
    if (next === 'settings') setTab('settings')
    else if (next === 'analysis') {
      const config: Setup = { ...setup, mode: 'analysis', side: game.orientation }
      const imported = gameAt(game.start, game.history, game.history.length)
      for (const [key, value] of Object.entries(game.game.getHeaders())) imported.setHeader(key, value)
      game.begin(config, imported)
      game.seek(game.cursor)
      setSetup(config)
      setTab('moves')
    } else {
      setTab('game')
      if (next === 'bots') setSetup({ ...setup, mode: 'bot' })
    }
    if (next !== 'play') showPanel()
    else if (window.matchMedia('(max-width: 800px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function launch() {
    if (sound) unlockAudio()
    game.begin(setup)
    setLoadError('')
    setView(setup.mode === 'analysis' ? 'analysis' : setup.mode === 'bot' && view === 'bots' ? 'bots' : 'play')
    setTab('moves')
    if (window.matchMedia('(max-width: 800px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const evalKey = `${game.session}:${game.cursor}:${game.history[game.cursor - 1]?.after ?? game.start}`
  const positionScore = analysis.evaluation?.key === evalKey ? analysis.evaluation.score : 0
  const review = analysis.review?.key === `${game.session}:${game.history.length}` ? analysis.review : null
  const reviewing = game.cursor !== game.history.length
  const turn = game.game.turn() === 'w' ? 'White' : 'Black'
  const evalVisible = evaluation
  const header = view === 'analysis' ? 'Analysis board' : view === 'bots' ? 'Play vs bots' : 'Play chess'
  return <div className="app-shell">
    <aside className="navigation" aria-label="Main navigation">
      <button className="brand" onClick={() => choose('play')} aria-label={title + ' home'}><span className="brand-mark"><Piece type="n" color="w" theme="flat" /></span><span>{title}</span></button>
      <nav>{nav.map(({ key, label, Icon }) => <button key={key} className="nav-button" aria-current={view === key ? 'page' : undefined} onClick={() => choose(key)}><Icon size={20} strokeWidth={1.9} /><span>{label}</span></button>)}</nav>
      <div className="nav-bottom"><button className="nav-button" onClick={() => help.current?.showModal()}><CircleHelp size={19} /><span>How to play</span></button><div className="local-status"><i /> Local workspace</div></div>
    </aside>
    <main className="main-workspace">
      <header className="workspace-header">
        <div><h1>{header}</h1><p>{game.setup.mode === 'analysis' ? 'Explore a position and test your ideas.' : 'Your board, your pace.'}</p></div>
        <div className="header-actions">
          <button className="icon-button header-button" aria-label={sound ? 'Mute sound' : 'Unmute sound'} title={sound ? 'Mute sound' : 'Unmute sound'} onClick={() => { if (!sound) unlockAudio(); update({ sound: !sound }) }}>{sound ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
          <button className="icon-button header-button" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => help.current?.showModal()}><Keyboard size={19} /></button>
        </div>
      </header>
      {loadError && <p className="form-error" role="alert">{loadError}</p>}
      <div className="workspace-grid">
        <section className="stage" aria-label="Board and players">
          <div className={`board-frame ${evalVisible ? 'has-eval' : ''}`}>
            <div className="top-player"><PlayerBar color={opposite(game.orientation)} /></div>
            {evalVisible && <EvalBar score={positionScore} orientation={game.orientation} />}
            <Chessboard />
            <div className="bottom-player"><PlayerBar color={game.orientation} /></div>
          </div>
          <div className="board-status"><span><i className={game.result ? 'status-ended' : ''} />{game.result ? 'Game finished' : reviewing ? 'Reviewing position' : `${turn} to move`}</span><span>{game.setup.mode === 'analysis' ? 'Analysis' : game.clock.preset.detail === 'Untimed' ? 'Untimed' : `${game.clock.preset.detail} · ${game.clock.preset.base / 60}+${game.clock.preset.bonus}`}</span></div>
        </section>
        <aside className="side-column" ref={sidebar} aria-label="Game controls">
          <div className="side-panel">
            <div className="panel-tabs" aria-label="Game panels">
              {tabs.map(({ key, label, Icon }) => <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}><Icon size={16} />{label}</button>)}
              {tab === 'settings' && <button aria-pressed="true" title="Settings" aria-label="Settings"><Settings2 size={17} /></button>}
            </div>
            {tab === 'game' && <SetupPanel setup={setup} update={setSetup} start={launch} />}
            {tab === 'moves' && <MoveList />}
            {tab === 'share' && <SharePanel loaded={() => { setSetup(useGame.getState().setup); setView('analysis'); setTab('moves'); setLoadError('') }} />}
            {tab === 'settings' && <SettingsPanel />}
            <div className="board-controls">
              <button className="icon-button" aria-label="First move" title="First move (Home)" onClick={() => game.seek(0)} disabled={game.cursor === 0}><ChevronFirst size={19} /></button>
              <button className="icon-button" aria-label="Previous move" title="Previous move (Left arrow)" onClick={() => game.seek(game.cursor - 1)} disabled={game.cursor === 0}><ChevronLeft size={19} /></button>
              <button className="icon-button" aria-label="Next move" title="Next move (Right arrow)" onClick={() => game.seek(game.cursor + 1)} disabled={!reviewing}><ChevronRight size={19} /></button>
              <button className="icon-button" aria-label="Latest move" title="Latest move (End)" onClick={() => game.seek(game.history.length)} disabled={!reviewing}><ChevronLast size={19} /></button>
              <button className="icon-button flip-button" aria-label="Flip board" title="Flip board (F)" onClick={game.flip}><ArrowDownUp size={16} /></button>
            </div>
          </div>
          {game.result && <div className="result-card">
            <Trophy size={21} /><div className="result-copy"><h2>{game.result.winner ? `${game.result.winner === 'w' ? 'White' : 'Black'} wins` : 'Draw'}</h2>
              <p>{game.result.title}{review ? ` · Final eval ${evaluationLabel(review.score)}` : analysis.error ? '' : ' · Evaluating game…'}</p>
              {review && <p>Estimated accuracy · White {review.accuracy.w === null ? '—' : review.accuracy.w + '%'} · Black {review.accuracy.b === null ? '—' : review.accuracy.b + '%'}</p>}
              {archive.status !== 'idle' && <p role="status">{
                archive.status === 'saved' ? 'Saved to game archive' : archive.status === 'saving' ? 'Saving game…' : archive.status === 'pending' ? 'Saved locally · Upload pending' : 'Archive unavailable'
              } {(archive.status === 'pending' || archive.status === 'failed') && <button className="retry-save" onClick={() => void archive.retry()}>Retry</button>}</p>}
              <div className="result-actions"><button onClick={() => game.begin(game.setup, undefined, game.human)}>Rematch</button><button onClick={() => { game.seek(0); setTab('moves') }}>Review game</button><button onClick={() => { setTab('game'); setView('play') }}>New game</button></div>
            </div>
          </div>}
          {!game.result && <div className="shortcut-note"><Flag size={14} /><span>Right-click the board to mark squares or draw arrows.</span></div>}
        </aside>
      </div>
    </main>
    <dialog className="dialog help-dialog" ref={help}>
      <div className="dialog-heading"><h2>Board controls</h2><button className="icon-button" aria-label="Close" onClick={() => help.current?.close()}><X size={19} /></button></div>
      <dl><div><dt>Move a piece</dt><dd>Drag it or select its destination</dd></div><div><dt>Step through moves</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd></div><div><dt>Jump to start or end</dt><dd><kbd>Home</kbd> <kbd>End</kbd></dd></div><div><dt>Flip the board</dt><dd><kbd>F</kbd></dd></div></dl>
      <p>Right-click to mark a square or right-drag to draw an arrow. Hold Shift for green, Alt for blue, or Ctrl for amber. Left-click the board to clear marks.</p>
    </dialog>
  </div>
}
