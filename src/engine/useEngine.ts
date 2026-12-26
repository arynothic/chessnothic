'use client'
import { useEffect } from 'react'
import { useGame } from '@/store/game'
import { useAnalysis } from '@/store/analysis'
import { usePreferences } from '@/store/preferences'
import { timeLeft } from '@/utils/clock'
import { EngineClient } from './client'

/** Created on first request and shared for as long as the workspace is mounted. */
const engine = new EngineClient(() => new Worker(new URL('./engine.worker.ts', import.meta.url)))
const busy = new Set<'play' | 'eval'>()
function mark(kind: 'play' | 'eval', active: boolean) {
  if (active) busy.add(kind)
  else busy.delete(kind)
  useAnalysis.setState({ thinking: busy.size > 0 })
}

export function useEngine(reviewRequested = false) {
  const { game, start, cursor, history, setup, human, result, session } = useGame()
  const evaluation = usePreferences(state => state.evaluation)
  const headerResult = game.getHeaders().Result
  const finished = result !== null || (setup.mode === 'analysis' && (headerResult === '1-0' || headerResult === '0-1' || headerResult === '1/2-1/2'))
  const studying = setup.mode === 'analysis' || finished

  useEffect(() => () => engine.dispose(), [])

  useEffect(() => {
    useAnalysis.setState({ error: false })
    if (result || setup.mode !== 'bot' || game.turn() === human) return
    let cancel: (() => void) | undefined
    const timer = window.setTimeout(() => {
      const { bot } = setup
      const { clock } = useGame.getState()
      const turn = game.turn()
      // Low on time, a bot spends no more than a fortieth of what is left.
      const allowance = clock.preset.base ? timeLeft(clock, turn, turn, Date.now()) / 40 : Infinity
      cancel = engine.request({
        kind: 'play', fen: start, moves: history, depth: bot.depth, budget: Math.max(20, Math.min(bot.budget ?? 460, allowance)),
        variety: bot.variety, aggression: bot.aggression, blunderRate: bot.blunderRate, bookDepth: bot.bookDepth, openings: bot.openings,
      }, reply => {
        mark('play', false)
        if (reply.move && useGame.getState().game === game && useGame.getState().session === session) useGame.getState().play(reply.move, 'bot')
      }, () => {
        mark('play', false)
        if (useGame.getState().game !== game) return
        const [move] = game.moves({ verbose: true })
        useAnalysis.setState({ error: true })
        if (move) useGame.getState().play(move, 'bot')
      })
    }, 220)
    mark('play', true)
    return () => { window.clearTimeout(timer); cancel?.(); mark('play', false) }
  }, [game, start, history, setup, human, result, session])

  useEffect(() => {
    if (!evaluation) return
    const key = `${session}:${cursor}:${history[cursor - 1]?.after ?? start}`
    mark('eval', true)
    const cancel = engine.request(
      { kind: 'eval', fen: start, moves: history.slice(0, cursor), depth: studying ? 24 : 12, budget: studying ? 1500 : 400, multiPv: studying ? 3 : 1 },
      ({ score, depth, lines, partial }) => {
        useAnalysis.setState({ evaluation: { key, score, depth }, pvLines: lines ?? [] })
        if (!partial) mark('eval', false)
      },
      () => { mark('eval', false); useAnalysis.setState({ error: true }) })
    // Old lines would draw arrows for the wrong position, so clear them on the way out.
    return () => { cancel(); mark('eval', false); useAnalysis.setState({ pvLines: [] }) }
  }, [cursor, evaluation, history, session, start, studying])

  useEffect(() => {
    const key = `${session}:${history.length}`
    if (!history.length || (!finished && !(reviewRequested && setup.mode === 'analysis'))) return
    // Reuse an already completed review when switching tabs on the same game.
    if (useAnalysis.getState().review?.key === key) return
    let cancel: (() => void) | undefined
    const timer = window.setTimeout(() => {
      // Long games get less time per move so a review stays under roughly ten seconds.
      const budget = Math.max(35, Math.min(120, 9000 / (history.length + 1)))
      cancel = engine.request({ kind: 'review', fen: start, moves: history, depth: 14, budget },
        ({ score, accuracy, review, progress }) => {
          if (review && accuracy) useAnalysis.setState({ review: { key, score, ...review }, reviewProgress: null })
          else if (progress !== undefined) useAnalysis.setState({ reviewProgress: progress })
        },
        () => useAnalysis.setState({ error: true, reviewProgress: null }))
    }, finished ? 0 : 180)
    return () => {
      window.clearTimeout(timer)
      cancel?.()
      if (useAnalysis.getState().reviewProgress !== null) useAnalysis.setState({ reviewProgress: null })
    }
  }, [finished, history, reviewRequested, session, setup.mode, start])
}
