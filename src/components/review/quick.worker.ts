import { quickLook } from './review'

export interface QuickRequest { fens: string[]; count: number }
export type QuickReply = { fen: string } & ReturnType<typeof quickLook>

self.addEventListener('message', ({ data }: MessageEvent<QuickRequest>) => {
  for (const fen of data.fens) self.postMessage({ fen, ...quickLook(fen, data.count) } satisfies QuickReply)
})
