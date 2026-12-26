'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  ArrowDownUp, Bot, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, CircleHelp, Flag, Gamepad2,
  Handshake, History, Keyboard, ListOrdered, Puzzle, RotateCcw, ScanLine, Settings2, Share2, SlidersHorizontal, Sparkles, Trophy, Volume2, VolumeX, X,
} from 'lucide-react'
import { Chessboard } from './board/Chessboard'
import { EvalBar } from './board/EvalBar'
import { Piece } from './pieces/Piece'
import { PlayerBar } from './player/PlayerBar'
import { SetupPanel } from './sidebar/SetupPanel'
import { MoveList } from './sidebar/MoveList'
import { SharePanel } from './sidebar/SharePanel'
import { SettingsPanel } from './sidebar/SettingsPanel'
import { GameReviewPanel } from './review/GameReviewPanel'
import { EngineLines } from './review/EngineLines'
import { PuzzleTrainer } from './puzzles/PuzzleTrainer'
import { GameLibrary } from './history/GameLibrary'
import { defaultSetup, useGame, type Setup } from '@/store/game'
import { useArchive } from '@/store/useArchive'
import { useAnalysis } from '@/store/analysis'
import { useLibraryRecorder } from '@/store/library'
import { usePreferences } from '@/store/preferences'
import { useEngine } from '@/engine/useEngine'
import { evaluationLabel } from '@/engine/search'
import { gameAt, opposite, readGame } from '@/utils/chess'
import { boardThemes } from '@/utils/themes'
import { unlockAudio } from '@/utils/sound'

type Tab = 'game' | 'moves' | 'review' | 'share' | 'settings'
type View = 'play' | 'analysis' | 'puzzles' | 'bots' | 'history' | 'settings'
const nav = [
  { key: 'play', label: 'Play', Icon: Gamepad2 },
  { key: 'analysis', label: 'Analysis', Icon: ScanLine },
  { key: 'puzzles', label: 'Puzzles', Icon: Puzzle },
  { key: 'bots', label: 'Bots', Icon: Bot },
  { key: 'history', label: 'History', Icon: History },
  { key: 'settings', label: 'Settings', Icon: Settings2 },
] as const
const tabs = [
  { key: 'game', label: 'Game', Icon: SlidersHorizontal },
  { key: 'moves', label: 'Moves', Icon: ListOrdered },
  { key: 'review', label: 'Review', Icon: Sparkles },
  { key: 'share', label: 'Share', Icon: Share2 },
  { key: 'settings', label: 'Settings', Icon: Settings2 },
] as const

const analysisSetup: Setup = { ...defaultSetup, mode: 'analysis' }

export function Workspace({ title, initialFen, initialError }: { title: string; initialFen?: string; initialError: string }) {
  const game = useGame()
  const { sound, evaluation, theme, update } = usePreferences()
  const analysis = useAnalysis()
  const archive = useArchive()
  const [setup, setSetup] = useState<Setup>(initialFen ? analysisSetup : defaultSetup)
  const [{ tab, moved }, showTab] = useState<{ tab: Tab; moved: boolean }>({ tab: initialFen ? 'moves' : 'game', moved: false })
  const setTab = (next: Tab) => showTab(old => old.tab === next ? old : { tab: next, moved: true })
  const [view, setView] = useState<View>(initialFen ? 'analysis' : 'play')
  const [loadError, setLoadError] = useState(initialError)
  const help = useRef<HTMLDialogElement>(null)
  const sidebar = useRef<HTMLElement>(null)
  const isFullView = view === 'puzzles' || view === 'history'
  useEngine(tab === 'review')
  useEffect(() => { void usePreferences.persist.rehydrate() }, [])
  useEffect(() => {
    if (initialFen) useGame.getState().begin(analysisSetup, readGame(initialFen, 'FEN'))
  }, [initialFen])

  useEffect(() => {
    if (isFullView) return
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
  }, [isFullView])
  function showPanel() {
    if (window.matchMedia('(max-width: 800px)').matches) sidebar.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  function choose(next: View) {
    setView(next)
    if (next === 'puzzles' || next === 'history') {
      if (window.matchMedia('(max-width: 800px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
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
  // Hold the last score while the engine reads a new position, so the bar never dips to 0.0 between moves.
  const currentEval = analysis.evaluation?.key.startsWith(`${game.session}:`) ? analysis.evaluation : null
  const positionScore = currentEval?.score ?? 0
  const review = analysis.review?.key === `${game.session}:${game.history.length}` ? analysis.review : null
  useLibraryRecorder(review?.accuracy)
  const reviewing = game.cursor !== game.history.length
  const turn = game.game.turn() === 'w' ? 'White' : 'Black'
  const lastMove = game.history[game.cursor - 1]
  const status = game.result ? 'Game finished' : reviewing ? 'Reviewing position' : `${turn} to move`
  const pace = game.setup.mode === 'analysis' ? 'Analysis' : game.clock.preset.base ? `${game.clock.preset.detail} ${game.clock.preset.base / 60}+${game.clock.preset.bonus}` : 'Untimed'
  const accuracy = (color: 'w' | 'b') => review?.accuracy[color] == null ? '—' : `${review.accuracy[color]}%`
  const header = view === 'analysis' ? 'Analysis board' : view === 'bots' ? 'Play vs bots' : view === 'puzzles' ? 'Puzzles' : view === 'history' ? 'Game history' : 'Play chess'
  return <div className="app-shell">
    <aside className="navigation" aria-label="Main navigation">
      <button className="brand" onClick={() => choose('play')} aria-label={title + ' home'}><span className="brand-mark"><Piece type="n" color="w" tint /></span><span>{title}</span></button>
      <nav>{nav.map(({ key, label, Icon }) => <button key={key} className="nav-button" aria-current={view === key ? 'page' : undefined} onClick={() => choose(key)}><Icon size={20} strokeWidth={1.9} /><span>{label}</span></button>)}</nav>
      <div className="nav-bottom"><button className="nav-button" onClick={() => help.current?.showModal()}><CircleHelp size={19} /><span>How to play</span></button><div className="local-status"><i /> Local workspace</div></div>
    </aside>
    <main className={`main-workspace ${isFullView ? 'is-full' : ''}`}>
      <header className="workspace-header">
        <div className="workspace-title"><h1>{header}</h1>
          {!isFullView && <p className="board-status"><i className={game.result ? 'status-ended' : ''} /><span>{status}</span><span className="pace">{pace}</span></p>}
        </div>
        <div className="header-actions">
          <button className="icon-button header-button" aria-label={sound ? 'Mute sound' : 'Unmute sound'} title={sound ? 'Mute sound' : 'Unmute sound'} onClick={() => { if (!sound) unlockAudio(); update({ sound: !sound }) }}>{sound ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
          <button className="icon-button header-button" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => help.current?.showModal()}><Keyboard size={18} /></button>
        </div>
        {!isFullView && loadError && <p className="form-error" role="alert">{loadError}</p>}
      </header>
      {view === 'puzzles' ? <div className="full-view"><PuzzleTrainer /></div>
        : view === 'history' ? <div className="full-view history-view"><GameLibrary onOpen={() => { setSetup(useGame.getState().setup); setView('analysis'); setTab('review'); setLoadError('') }} onPlay={() => choose('play')} /></div>
          : <>
      <section className="stage" aria-label="Board and players">
        <div className={`board-frame ${evaluation ? 'has-eval' : ''}`} style={{ '--bezel': boardThemes[theme].bezel } as CSSProperties}>
          <div className="top-player"><PlayerBar color={opposite(game.orientation)} /></div>
          {evaluation && <EvalBar score={positionScore} orientation={game.orientation} depth={currentEval?.depth} />}
          <Chessboard />
          <div className="bottom-player"><PlayerBar color={game.orientation} /></div>
        </div>
        {/* The Moves tab announces moves itself. */}
        <p className="sr-only" role="status">{lastMove && tab !== 'moves' ? `${lastMove.color === 'w' ? 'White' : 'Black'} played ${lastMove.san}. ${status}.` : ''}</p>
      </section>
      <aside className="side-column" ref={sidebar} aria-label="Game controls">
        {game.result && <div className="result-card" key={game.session}>
          <div className="result-heading">
            <span className="result-icon">{game.result.winner ? <Trophy size={20} /> : <Handshake size={20} />}</span>
            <div><h2>{game.result.winner ? `${game.result.winner === 'w' ? 'White' : 'Black'} wins` : 'Draw'}</h2><p>{game.result.title}</p></div>
          </div>
          <dl className="result-stats">
            <div><dt>White accuracy</dt><dd>{accuracy('w')}</dd></div><div><dt>Black accuracy</dt><dd>{accuracy('b')}</dd></div><div><dt>Final eval</dt><dd>{review ? evaluationLabel(review.score) : '—'}</dd></div>
          </dl>
          <div className="result-actions">
            <button className="primary-button" onClick={() => game.begin(game.setup, undefined, game.human)}><RotateCcw size={16} />Rematch</button>
            <button className="secondary-button" onClick={() => { game.seek(0); setTab('review') }}>Review</button>
            <button className="secondary-button" onClick={() => { setTab('game'); setView('play') }}>New game</button>
          </div>
          <p className="result-note" role="status">{review || analysis.error ? '' : 'Evaluating game… '}{
            { idle: '', saved: 'Saved to game archive', saving: 'Saving game…', pending: 'Saved locally. Upload pending.', failed: 'Archive unavailable.' }[archive.status]
          } {(archive.status === 'pending' || archive.status === 'failed') && <button className="retry-save" onClick={() => void archive.retry()}>Retry</button>}</p>
        </div>}
        <div className="side-panel">
          <div className="panel-tabs segmented" role="group" aria-label="Game panels" style={{ '--count': tabs.length, '--index': tabs.findIndex(({ key }) => key === tab) } as CSSProperties}>
            {tabs.map(({ key, label, Icon }) => <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}><Icon size={15} />{label}</button>)}
          </div>
          <div className={`panel-view ${moved ? 'panel-enter' : ''}`} key={tab}>
            {tab === 'game' && <SetupPanel setup={setup} update={setSetup} start={launch} />}
            {tab === 'moves' && <MoveList />}
            {tab === 'review' && <>
              <GameReviewPanel
                progress={analysis.reviewProgress}
                accuracy={review?.accuracy}
                scores={review?.evalSeries?.map(point => point.score)}
                bestMoves={review?.classifications?.map(move => move.bestSan)}
                classifications={review?.classifications?.map(move => move.label)}
                explanations={review?.classifications?.map(move => move.explanation)}
              />
              {(game.result || game.setup.mode === 'analysis') && (
                <div className="review-lines">
                  <EngineLines
                    fen={lastMove?.after ?? game.start}
                    orientation={game.orientation}
                    thinking={analysis.thinking}
                    lines={analysis.pvLines.map(line => ({ score: line.score, moves: line.san, depth: line.depth }))}
                    depth={analysis.pvLines[0]?.depth}
                    nps={analysis.pvLines[0]?.nps}
                  />
                </div>
              )}
            </>}
            {tab === 'share' && <SharePanel loaded={() => { setSetup(useGame.getState().setup); setView('analysis'); setTab('moves'); setLoadError('') }} />}
            {tab === 'settings' && <SettingsPanel />}
          </div>
          <div className="board-controls">
            <button className="icon-button" aria-label="First move" title="First move (Home)" onClick={() => game.seek(0)} disabled={game.cursor === 0}><ChevronFirst size={20} /></button>
            <button className="icon-button" aria-label="Previous move" title="Previous move (Left arrow)" onClick={() => game.seek(game.cursor - 1)} disabled={game.cursor === 0}><ChevronLeft size={20} /></button>
            <button className="icon-button" aria-label="Next move" title="Next move (Right arrow)" onClick={() => game.seek(game.cursor + 1)} disabled={!reviewing}><ChevronRight size={20} /></button>
            <button className="icon-button" aria-label="Latest move" title="Latest move (End)" onClick={() => game.seek(game.history.length)} disabled={!reviewing}><ChevronLast size={20} /></button>
            <button className="icon-button flip-button" aria-label="Flip board" title="Flip board (F)" onClick={game.flip}><ArrowDownUp size={17} /></button>
          </div>
        </div>
        {!game.result && <p className="shortcut-note"><Flag size={14} /><span>Right-click the board to mark squares or draw arrows.</span></p>}
      </aside>
          </>}
    </main>
    <dialog className="dialog help-dialog" ref={help} aria-labelledby="help-title">
      <div className="dialog-heading"><h2 id="help-title">Board controls</h2><button className="icon-button" aria-label="Close" onClick={() => help.current?.close()}><X size={19} /></button></div>
      <dl><div><dt>Move a piece</dt><dd>Drag it or select its destination</dd></div><div><dt>Step through moves</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd></div><div><dt>Jump to start or end</dt><dd><kbd>Home</kbd> <kbd>End</kbd></dd></div><div><dt>Flip the board</dt><dd><kbd>F</kbd></dd></div></dl>
      <p>Right-click to mark a square or right-drag to draw an arrow. Hold Shift for green, Alt for blue, or Ctrl for amber. Left-click the board to clear marks.</p>
    </dialog>
  </div>
}
