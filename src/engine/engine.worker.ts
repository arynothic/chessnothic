import type { EngineCancel, EngineMessage } from './protocol'
import { createScheduler } from './scheduler'

const receive = createScheduler(reply => self.postMessage(reply))
self.addEventListener('message', ({ data }: MessageEvent<EngineMessage | EngineCancel>) => receive(data))
