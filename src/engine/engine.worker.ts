import { Chess } from 'chess.js'
import { estimatedAccuracy, search } from './search'
import type { EngineMessage, EngineReply } from './protocol'

self.addEventListener('message', ({ data }: MessageEvent<EngineMessage>) => {
  const { id, task } = data
  const position = new Chess(task.fen)
  const first = position.turn()
  const scores: number[] = []
  for (const move of task.moves) {
    if (task.kind === 'review') scores.push(search(position, task.depth, task.budget).score)
    position.move(move)
  }
  const result = search(position, task.depth, task.budget, task.variety, task.aggression)
  const reply: EngineReply = { id, ...result }
  if (task.kind === 'review') reply.accuracy = estimatedAccuracy([...scores, result.score], first)
  self.postMessage(reply)
})
