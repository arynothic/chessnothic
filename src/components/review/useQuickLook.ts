'use client'
import { useEffect, useState } from 'react'
import type { quickLook } from './review'
import type { QuickReply, QuickRequest } from './quick.worker'

type Look = ReturnType<typeof quickLook>
const cacheLimit = 2000
const cache = new Map<string, Look>()

/** Scores positions in a worker. Returns one entry per position, with undefined for those still pending. */
export function useQuickLook(fens: readonly string[], { count = 1, enabled = true } = {}) {
  const [, refresh] = useState(0)
  const [failed, setFailed] = useState(false)
  const key = enabled ? fens.join('|') : ''
  useEffect(() => {
    const pending = [...new Set(key ? key.split('|') : [])].filter(fen => !cache.has(`${count}:${fen}`))
    if (!pending.length) return
    if (cache.size > cacheLimit) cache.clear()
    let worker: Worker | undefined
    const timer = window.setTimeout(() => {
      try { worker = new Worker(new URL('./quick.worker.ts', import.meta.url)) } catch { setFailed(true); return }
      let left = pending.length
      worker.onmessage = ({ data: { fen, score, lines } }: MessageEvent<QuickReply>) => {
        cache.set(`${count}:${fen}`, { score, lines })
        refresh(value => value + 1)
        if (--left === 0) worker?.terminate()
      }
      worker.onerror = () => { worker?.terminate(); setFailed(true) }
      worker.postMessage({ fens: pending, count } satisfies QuickRequest)
    }, 120)
    return () => { window.clearTimeout(timer); worker?.terminate() }
  }, [key, count])
  const looks = enabled ? fens.map(fen => cache.get(`${count}:${fen}`)) : []
  const done = looks.filter(Boolean).length
  return { looks, done, complete: enabled && done === fens.length, failed }
}
