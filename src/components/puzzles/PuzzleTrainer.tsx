'use client'
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarDays, Check, Eye, Flame, Lightbulb, RotateCcw, SkipForward, Timer, X } from 'lucide-react'
import { Chess, type Move, type Square } from 'chess.js'
import { usePreferences } from '@/store/preferences'
import { dailyPuzzle, getPuzzle, rushStrikes, themePool, usePuzzles, type Rush, type ThemeFilter } from '@/store/puzzles'
import { playSound, unlockAudio } from '@/utils/sound'
import { PuzzleBoard, type BoardMove } from './PuzzleBoard'
import { puzzleThemes, puzzles, type Puzzle } from './puzzles.data'
import styles from './PuzzleTrainer.module.css'

type Status = 'solving' | 'wrong' | 'solved' | 'revealing' | 'shown'
const filters = [['all', 'All themes'], ...Object.entries(puzzleThemes)] as [ThemeFilter, string][]

function sounds(move: Move) {
  if (!usePreferences.getState().sound) return
  unlockAudio()
  playSound(/[+#]$/.test(move.san) ? 'check' : move.captured ? 'capture' : 'move')
}
function replay(puzzle: Puzzle, ply: number) {
  const game = new Chess(puzzle.fen)
  let last = { from: puzzle.last.slice(0, 2) as Square, to: puzzle.last.slice(2, 4) as Square }
  for (const san of puzzle.solution.slice(0, ply)) {
    const { from, to } = game.move(san)
    last = { from, to }
  }
  return { fen: game.fen(), last, turn: game.turn() }
}

export function PuzzleTrainer() {
  const store = usePuzzles()
  const { hydrate, checkRush, rush } = store
  useEffect(() => { hydrate() }, [hydrate])
  const running = rush?.status === 'running'
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => checkRush(), 200)
    return () => window.clearInterval(timer)
  }, [running, checkRush])

  return <section className={styles.trainer} aria-label="Puzzle trainer">
    {rush?.status === 'finished' ? <RushResult rush={rush} /> : <Session key={store.serving} puzzle={getPuzzle(store.currentId)} />}
  </section>
}

function Session({ puzzle }: { puzzle: Puzzle }) {
  const store = usePuzzles()
  const { rush, solve, fail, next, nextRush } = store
  const inRush = rush !== null
  const [ply, setPly] = useState(0)
  const [status, setStatus] = useState<Status>('solving')
  const [hint, setHint] = useState(0)
  /** A position that is not on the solution line: a wrong try, or a different checkmate. */
  const [aside, setAside] = useState<{ fen: string; last: { from: Square; to: Square }; san: string } | null>(null)
  const [missed, setMissed] = useState(false)
  const line = useMemo(() => replay(puzzle, ply), [puzzle, ply])
  const side = puzzle.fen.split(' ')[1] as 'w' | 'b'
  const { solution } = puzzle
  const yourMove = status === 'solving' && ply % 2 === 0

  // Play the opponent's reply, or the whole line when showing the solution.
  useEffect(() => {
    if (!(status === 'solving' && ply % 2 === 1) && status !== 'revealing') return
    const timer = window.setTimeout(() => {
      const move = new Chess(line.fen).move(solution[ply])
      sounds(move)
      setPly(ply + 1)
      if (status === 'revealing' && ply + 1 === solution.length) setStatus('shown')
    }, status === 'revealing' ? 750 : 420)
    return () => window.clearTimeout(timer)
  }, [status, ply, line.fen, solution])
  // Take a wrong move back. In Puzzle Rush, move on after every answer.
  useEffect(() => {
    if (status !== 'wrong' && !(inRush && status === 'solved')) return
    const timer = window.setTimeout(() => {
      if (inRush) nextRush()
      else { setAside(null); setStatus('solving') }
    }, status === 'wrong' ? 750 : 450)
    return () => window.clearTimeout(timer)
  }, [status, inRush, nextRush])

  function play(choice: BoardMove) {
    if (!yourMove) return
    const game = new Chess(line.fen)
    const move = game.move(choice)
    sounds(move)
    setHint(0)
    const expected = move.san === solution[ply]
    // Any checkmate solves a puzzle, even one that is not in the line.
    if (!expected) setAside({ fen: game.fen(), last: { from: move.from, to: move.to }, san: move.san })
    if (!expected && !game.isCheckmate()) {
      setStatus('wrong')
      setMissed(true)
      fail()
      return
    }
    if (expected) setPly(ply + 1)
    if (!expected || ply + 1 === solution.length) { setStatus('solved'); solve() }
  }
  function showHint() {
    if (!hint) store.hint()
    setHint(Math.min(2, hint + 1))
  }
  function reveal() {
    fail()
    setHint(0)
    setAside(null)
    setStatus('revealing')
  }

  const answer = hint && yourMove ? new Chess(line.fen).move(solution[ply]) : null
  const done = status === 'solved' || status === 'shown'
  const change = store.lastChange
  const message = {
    solving: ply ? yourMove ? 'Correct. Keep going.' : 'Correct.' : `${side === 'w' ? 'White' : 'Black'} to move`,
    wrong: `${aside?.san ?? 'That'} is not the move.`,
    solved: missed ? 'You found it.' : 'Puzzle solved!',
    revealing: 'Showing the solution…',
    shown: 'That was the solution.',
  }[status]
  const daily = store.today ? dailyPuzzle(store.today) : null

  return <>
    <div className={styles.stage}>
      <PuzzleBoard fen={aside?.fen ?? line.fen} lastMove={aside?.last ?? line.last} orientation={side} onMove={yourMove ? play : undefined}
        feedback={status === 'wrong' ? 'wrong' : status === 'solved' || (status === 'solving' && ply % 2 === 1) ? 'correct' : null}
        hintFrom={answer?.from} hintTo={hint > 1 ? answer?.to : undefined} />
    </div>
    <div className={styles.side}>
      {rush ? <RushBar rush={rush} /> : <>
        <header className={styles.heading}>
          <h2>Puzzles</h2>
          <dl>
            <div><dt>Rating</dt><dd>{store.rating}{change !== null && change !== 0 && <small data-up={change > 0 || undefined}>{change > 0 ? '+' : '−'}{Math.abs(change)}</small>}</dd></div>
            <div><dt>Streak</dt><dd><Flame size={15} aria-hidden="true" />{store.streak}</dd></div>
            <div><dt>Best</dt><dd>{store.bestStreak}</dd></div>
            <div><dt>Solved</dt><dd>{store.solved.length}<span>/{puzzles.length}</span></dd></div>
          </dl>
        </header>
        <div className={styles.modes}>
          <button type="button" disabled={!daily} aria-pressed={daily?.id === puzzle.id} onClick={() => daily && store.open(daily.id)}><CalendarDays size={16} />Daily puzzle{store.dailySolved && store.dailySolved === store.today && <Check size={14} aria-label="Solved today" />}</button>
          {([3, 5] as const).map(minutes => <button type="button" key={minutes} onClick={() => store.startRush(minutes)}><Timer size={16} />Rush {minutes} min<small>Best {store.rushBest[minutes]}</small></button>)}
        </div>
      </>}

      <div className={styles.status} role="status" data-status={status}>
        <span className={styles.statusIcon} aria-hidden="true">{status === 'wrong' ? <X size={18} /> : status === 'solved' || (status === 'solving' && ply > 0) ? <Check size={18} /> : status === 'revealing' || status === 'shown' ? <Eye size={18} /> : <i data-side={side} />}</span>
        <div><strong>{message}</strong><p>{done && !rush ? solution.join(' ') : status === 'solving' && !ply ? 'Find the best move.' : ''}</p></div>
      </div>

      {!rush && <>
        <div className={styles.actions}>
          {done ? <button type="button" className={styles.primary} onClick={next}>Next puzzle<ArrowRight size={16} /></button> : <>
            <button type="button" disabled={!yourMove || hint === 2} onClick={showHint}><Lightbulb size={16} />{hint ? 'Show target' : 'Hint'}</button>
            <button type="button" disabled={status === 'revealing'} onClick={reveal}><Eye size={16} />Show solution</button>
            <button type="button" onClick={store.skip} title="Your rating stays the same. Your streak ends."><SkipForward size={16} />Skip</button>
          </>}
        </div>
        <p className={styles.meta}>{done ? <>Rated {puzzle.rating} · {puzzle.themes.map(theme => puzzleThemes[theme]).join(', ')} · <a href={`https://lichess.org/training/${puzzle.id}`} target="_blank" rel="noreferrer">View on Lichess</a></> : `Puzzle rating ${puzzle.rating}`}</p>
        <fieldset className={styles.filters}>
          <legend>Theme</legend>
          {filters.map(([key, name]) => <button type="button" key={key} aria-pressed={store.theme === key} onClick={() => store.setTheme(key)}>{name}<small>{themePool(key).length}</small></button>)}
        </fieldset>
        <footer className={styles.footer}>
          <span>{store.hintsUsed} {store.hintsUsed === 1 ? 'hint' : 'hints'} used · {store.skipped} skipped</span>
          <button type="button" onClick={() => { if (window.confirm('Reset your puzzle rating, streaks, solved puzzles and Rush records?')) store.reset() }}><RotateCcw size={13} />Reset progress</button>
        </footer>
      </>}
    </div>
  </>
}

function RushBar({ rush }: { rush: Rush }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = window.setTimeout(tick)
    const timer = window.setInterval(tick, 200)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [])
  const left = now === null ? rush.minutes * 60 : Math.min(rush.minutes * 60, Math.max(0, Math.ceil((rush.endsAt - now) / 1000)))
  return <header className={styles.rush}>
    <div><small>Time</small><b role="timer" data-low={left <= 20 || undefined}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b></div>
    <div><small>Score</small><b>{rush.score}</b></div>
    <div><small>Strikes</small><span role="img" aria-label={`${rush.strikes} of ${rushStrikes} strikes`}>{Array.from({ length: rushStrikes }, (_, index) => <X key={index} size={20} data-used={index < rush.strikes || undefined} />)}</span></div>
    <button type="button" onClick={() => usePuzzles.getState().exitRush()}>End run</button>
  </header>
}

function RushResult({ rush }: { rush: Rush }) {
  const { rushBest, startRush, exitRush } = usePuzzles()
  const reason = { time: 'Time is up.', strikes: 'Three strikes.', cleared: 'You cleared every puzzle.' }[rush.reason ?? 'time']
  return <div className={styles.result} role="status">
    <Timer size={26} aria-hidden="true" />
    <h2>{rush.score} solved</h2>
    <p>{reason} {rush.record ? `That is your best ${rush.minutes}-minute run.` : `Your ${rush.minutes}-minute best is ${rushBest[rush.minutes]}.`}</p>
    <div className={styles.actions}>
      <button type="button" className={styles.primary} onClick={() => startRush(rush.minutes)}>Play again</button>
      <button type="button" onClick={exitRush}>Back to puzzles</button>
    </div>
  </div>
}
