'use client'
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw, ScanLine, Undo2 } from 'lucide-react'
import type { Color, Move } from 'chess.js'
import { useGame } from '@/store/game'
import { gameAt } from '@/utils/chess'
import { matchOpening } from '@/utils/openings'
import { EvalGraph } from './EvalGraph'
import { MoveBadge, badges } from './MoveBadge'
import {
  accuracyOf, classifications as allClasses, feedback, isKeyMoment, isRetryable, refineScores, reviewMoves, scoreLabel, sideName, winPercent,
  type Accuracy, type Classification, type RetryTarget, type ReviewedMove,
} from './review'
import { useQuickLook } from './useQuickLook'
import styles from './ReviewPanel.module.css'

export interface ReviewData {
  /** White-side centipawns for every position, including the start (history length + 1). */
  scores?: readonly number[] | null
  /** Best move before each ply, in SAN or UCI. */
  bestMoves?: readonly (string | null | undefined)[]
  secondScores?: readonly (number | null | undefined)[]
  classifications?: readonly (Classification | null | undefined)[]
  accuracy?: Accuracy | null
  /** Engine commentary for each ply. Replaces the built-in feedback text. */
  explanations?: readonly (string | null | undefined)[]
}
interface Snapshot { start: string; history: Move[]; headers: Record<string, string>; data: ReviewData; estimated: boolean }
interface Retry { snapshot: Snapshot; target: ReviewedMove; revealed: boolean }

const lineKey = (start: string, history: readonly Move[]) => `${start}|${history.map(move => move.lan).join(' ')}`
const numbered = (move: ReviewedMove, history: readonly Move[]) => {
  const number = history[move.ply - 1]?.before.split(' ')[5] ?? ''
  return `${number}${move.color === 'w' ? '.' : '…'} ${move.san}`
}

/** Puts a line on the main board in analysis mode, leaving out the moves after `ply`. */
function load(snapshot: Snapshot, side: Color, ply = snapshot.history.length) {
  const { begin, setup } = useGame.getState()
  const game = gameAt(snapshot.start, snapshot.history, ply)
  for (const [key, value] of Object.entries(snapshot.headers)) if (key !== 'Result') game.setHeader(key, value)
  begin({ ...setup, mode: 'analysis', side }, game)
}

export function GameReviewPanel({ names, progress = null, onRetryMistake, ...data }: ReviewData & {
  /** Finished fraction of a running engine review. The local estimate waits while this is set. */
  progress?: number | null
  names?: Record<Color, string>
  /** Replaces the built-in retry, which loads the position on the main board. */
  onRetryMistake?: (target: RetryTarget) => void
}) {
  const live = useGame()
  const [retry, setRetry] = useState<Retry | null>(null)
  const [kept, setKept] = useState<Snapshot | null>(null)
  // A retry ends by itself when another game is loaded or the player backs out of the position.
  const retrying = retry && live.start === retry.snapshot.start && live.history.length >= retry.target.ply - 1
    && live.history.slice(0, retry.target.ply - 1).every((move, index) => move.lan === retry.snapshot.history[index].lan) ? retry : null

  const start = retrying?.snapshot.start ?? live.start
  const history = retrying?.snapshot.history ?? live.history
  const key = lineKey(start, history)
  const remembered = retrying?.snapshot ?? (kept && lineKey(kept.start, kept.history) === key ? kept : null)
  const usable = (scores: ReviewData['scores']) => scores?.length === history.length + 1 && scores.every(Number.isFinite) ? scores : null
  const supplied = !retrying && usable(data.scores) ? data : remembered && !remembered.estimated ? remembered.data : null

  const reviewable = history.length > 0 && (live.setup.mode === 'analysis' || live.result !== null)
  const fens = useMemo(() => [start, ...history.map(move => move.after)], [start, history])
  const quick = useQuickLook(fens, { enabled: reviewable && !supplied && progress === null })
  const quickBest = quick.looks.slice(0, -1).map(look => look?.lines[0]?.moves[0])
  const scores = supplied?.scores ?? (quick.complete ? refineScores(quick.looks.map(look => look?.score ?? 0), quickBest, history) : null)
  const bestMoves = supplied ? supplied.bestMoves : quickBest
  const estimated = !supplied
  const moves = scores ? reviewMoves({ start, history, scores, bestMoves, secondScores: supplied?.secondScores, classifications: supplied?.classifications, estimated }) : []

  if (!reviewable) return <div className={styles.empty}>
    <ScanLine size={24} aria-hidden="true" />
    <h2>Game review</h2>
    <p>{history.length ? 'Finish this game to review it.' : 'Play or load a game to review it.'}</p>
  </div>
  if (!scores) return <div className={styles.empty} role="status">
    <ScanLine size={24} aria-hidden="true" />
    <h2>{quick.failed ? 'Review unavailable' : 'Reviewing your game…'}</h2>
    {quick.failed ? <p>The review could not start in this browser. Reload the page to try again.</p>
      : <progress max={1} value={progress ?? quick.done / fens.length} aria-label="Review progress" />}
  </div>

  const accuracy = supplied?.accuracy ?? accuracyOf(moves)
  const headers = live.game.getHeaders()
  const named = (color: Color) => {
    if (names) return names[color]
    const header = headers[color === 'w' ? 'White' : 'Black']
    if (header && header !== '?') return header
    return live.setup.mode === 'bot' ? color === live.human ? 'You' : live.setup.bot.name : sideName(color)
  }

  function begin(target: ReviewedMove) {
    if (onRetryMistake) { onRetryMistake({ ply: target.ply - 1, fen: history[target.ply - 1].before, move: target }); return }
    const snapshot: Snapshot = {
      start, history, headers, estimated,
      data: { scores, bestMoves, secondScores: supplied?.secondScores, classifications: supplied?.classifications, explanations: supplied?.explanations, accuracy },
    }
    load(snapshot, target.color, target.ply - 1)
    setKept(snapshot)
    setRetry({ snapshot, target, revealed: false })
  }

  if (retrying) return <RetryCard key={retrying.target.ply} retry={retrying} attempt={live.history[retrying.target.ply - 1]}
    reveal={() => setRetry({ ...retrying, revealed: true })}
    again={() => load(retrying.snapshot, retrying.target.color, retrying.target.ply - 1)}
    close={() => {
      load(retrying.snapshot, retrying.target.color)
      useGame.getState().seek(retrying.target.ply)
      setRetry(null)
    }} />

  const { cursor, seek } = live
  const current = moves[cursor - 1]
  const moments = moves.filter(isKeyMoment)
  const next = moments.find(move => move.ply > cursor)
  const previous = moments.findLast(move => move.ply < cursor)
  const worst = moves.filter(isRetryable).reduce<ReviewedMove | null>((top, move) => !top || move.loss > top.loss ? move : top, null)
  const opening = matchOpening(start, history.map(move => move.san))?.opening
  const position = moments.findIndex(move => move.ply === cursor)

  return <div className={styles.panel}>
    <header className={styles.heading}>
      <h2>Game review</h2>
      <p>{worst ? `The game turned on ${numbered(worst, history)}, a ${badges[worst.classification].label.toLowerCase()} by ${sideName(worst.color)}.` : 'Neither side made a serious mistake.'}{opening ? ` Opening: ${opening.name}.` : ''}</p>
      {estimated && <p className={styles.note}>Quick estimate. Labels and accuracy are approximate.</p>}
    </header>

    <div className={styles.accuracy}>
      {(['w', 'b'] as const).map(color => <AccuracyRing key={color} color={color} name={named(color)} value={accuracy[color]} />)}
    </div>

    <EvalGraph scores={scores} moves={moves} cursor={cursor} onSeek={seek} firstMoveNumber={Number(start.split(' ')[5]) || 1} />

    <div className={styles.stepper}>
      <button type="button" aria-label="Previous key moment" disabled={!previous} onClick={() => previous && seek(previous.ply)}><ChevronLeft size={17} /></button>
      <span>{!moments.length ? 'No key moments' : position < 0 ? `${moments.length} key moment${moments.length === 1 ? '' : 's'}` : `Key moment ${position + 1} of ${moments.length}`}</span>
      <button type="button" className={styles.nextMoment} disabled={!moments.length} onClick={() => seek((next ?? moments[0]).ply)}>{next || !moments.length ? 'Next key moment' : 'First key moment'}<ChevronRight size={16} /></button>
    </div>

    <article className={styles.feedback} aria-live="polite" style={current && { '--tone': badges[current.classification].color } as React.CSSProperties}>
      {current ? <>
        <header><MoveBadge classification={current.classification} size={26} decorative />
          <h3>{numbered(current, history)}<span>{badges[current.classification].label}</span></h3>
          <b>{scoreLabel(current.after)}</b></header>
        <p>{supplied?.explanations?.[current.ply - 1] || feedback(current, estimated)}</p>
        {isRetryable(current) && <button type="button" className={styles.retry} onClick={() => begin(current)}><RotateCcw size={15} />Retry this move</button>}
      </> : <p>Step through the game, or go straight to a key moment.</p>}
    </article>

    <table className={styles.matrix}>
      <caption>Moves by quality</caption>
      <thead><tr><th scope="col">Quality</th><th scope="col">White</th><th scope="col">Black</th></tr></thead>
      <tbody>{allClasses.map(name => {
        const count = (color: Color) => moves.filter(move => move.classification === name && move.color === color).length
        const [white, black] = [count('w'), count('b')]
        return <tr key={name} data-empty={!white && !black || undefined}><th scope="row"><MoveBadge classification={name} size={17} showLabel /></th><td>{white}</td><td>{black}</td></tr>
      })}</tbody>
    </table>
  </div>
}

function AccuracyRing({ color, name, value }: { color: Color; name: string; value: number | null }) {
  const length = 2 * Math.PI * 27
  return <div className={styles.ring}>
    <div role="img" aria-label={`${sideName(color)} accuracy ${value === null ? 'not available' : `${value}%`}`}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="27" className={styles.ringTrack} />
        {!!value && <circle cx="32" cy="32" r="27" className={styles.ringValue} strokeDasharray={`${length * value / 100} ${length}`} transform="rotate(-90 32 32)" />}
      </svg>
      <strong aria-hidden="true">{value ?? '—'}</strong>
    </div>
    <span><b>{name}</b><small><i data-side={color} />{sideName(color)} accuracy</small></span>
  </div>
}

function RetryCard({ retry: { target, revealed, snapshot }, attempt, reveal, again, close }: {
  retry: Retry; attempt?: Move; reveal: () => void; again: () => void; close: () => void
}) {
  const before = snapshot.history[target.ply - 1].before
  const known = !attempt || attempt.san === target.bestSan || attempt.san === target.san
  const { looks, complete, failed } = useQuickLook(attempt ? [before, attempt.after] : [], { enabled: !known })
  const chance = (score = 0) => target.color === 'w' ? winPercent(score) : 100 - winPercent(score)
  const loss = chance(looks[0]?.score) - chance(looks[1]?.score)
  const verdict = !attempt ? null
    : attempt.san === target.bestSan || attempt.san.endsWith('#') ? { good: true, text: `${attempt.san} is the move. Well found.` }
      : attempt.san === target.san ? { good: false, text: `${attempt.san} is the move from the game. Look for another idea.` }
        : failed ? { good: false, text: `${attempt.san} is not the suggested move.` }
          : !complete ? { good: null, text: `Checking ${attempt.san}…` }
            : loss < 5 ? { good: true, text: `${attempt.san} also holds up on a quick look.` }
              : { good: false, text: `${attempt.san} still loses ground. Try again.` }
  return <div className={styles.panel}>
    <header className={styles.heading}>
      <h2>Find a better move</h2>
      <p>{sideName(target.color)} played {numbered(target, snapshot.history)} here. Play a stronger move on the board.</p>
    </header>
    <div className={styles.verdict} role="status" data-good={verdict?.good ?? undefined}>
      {verdict?.text ?? `${sideName(target.color)} to move.`}
      {revealed && <p>{target.bestSan ? `Suggested move: ${target.bestSan}` : 'No suggested move is available for this position.'}</p>}
    </div>
    <div className={styles.actions}>
      {attempt && <button type="button" onClick={again}><RotateCcw size={15} />Try again</button>}
      {!revealed && <button type="button" onClick={reveal}>Show suggested move</button>}
      <button type="button" onClick={close}><Undo2 size={15} />Back to review</button>
    </div>
  </div>
}
