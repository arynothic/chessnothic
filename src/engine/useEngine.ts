'use client'
import { useEffect } from 'react'
import { useGame } from '@/store/game'
import { useAnalysis } from '@/store/analysis'
import { usePreferences } from '@/store/preferences'
import type { EngineMessage, EngineReply, EngineTask } from './protocol'

function request(task: EngineTask, receive: (reply: EngineReply) => void, fail: () => void) {
  let worker: Worker
  try { worker = new Worker(new URL('./engine.worker.ts', import.meta.url)) }
  catch { fail(); return () => undefined }
  worker.onmessage = (event: MessageEvent<EngineReply>) => {
    worker.terminate()
    receive(event.data)
  }
  worker.onerror = () => { worker.terminate(); fail() }
  const moves = task.moves.map(({ from, to, promotion }) => ({ from, to, promotion }))
  const message: EngineMessage = { id: 1, task: { ...task, moves } }
  worker.postMessage(message)
  return () => worker.terminate()
}

export function useEngine() {
  const { game, start, cursor, history, setup, human, result, session } = useGame()
  const evaluation = usePreferences(state => state.evaluation)
  useEffect(() => {
    useAnalysis.setState({ error: false })
    if (result || setup.mode !== 'bot' || game.turn() === human) return
    const timer = window.setTimeout(() => {
      cancel = request({ kind: 'play', fen: start, moves: history, depth: setup.bot.depth, budget: 460, variety: setup.bot.variety, aggression: setup.bot.aggression },
        reply => {
          if (reply.move && useGame.getState().game === game && useGame.getState().session === session) useGame.getState().play(reply.move, 'bot')
        },
        () => {
          if (useGame.getState().game !== game) return
          const [move] = game.moves({ verbose: true })
          useAnalysis.setState({ error: true })
          if (move) useGame.getState().play(move, 'bot')
        })
    }, 220)
    let cancel: (() => void) | undefined
    return () => { window.clearTimeout(timer); cancel?.() }
  }, [game, start, history, setup, human, result, session])

  useEffect(() => {
    if (!evaluation) return
    const key = `${session}:${cursor}:${history[cursor - 1]?.after ?? start}`
    return request({ kind: 'eval', fen: start, moves: history.slice(0, cursor), depth: 3, budget: 260 },
      reply => useAnalysis.setState({ evaluation: { key, score: reply.score } }),
      () => useAnalysis.setState({ error: true }))
  }, [cursor, evaluation, history, session, start])

  useEffect(() => {
    if (!result) return
    const key = `${session}:${history.length}`
    return request({ kind: 'review', fen: start, moves: history, depth: 2, budget: 55 },
      reply => {
        if (reply.accuracy) useAnalysis.setState({ review: { key, score: reply.score, accuracy: reply.accuracy } })
      },
      () => useAnalysis.setState({ error: true }))
  }, [history, result, session, start])
}
