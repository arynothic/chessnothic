import { Chess, DEFAULT_POSITION } from 'chess.js'
import { openings, type Opening } from '@/data/openings'

export interface BookMove {
  san: string
  /** The opening this move reaches, or the closest one it leads to. */
  opening: Opening
  family: string
  /** How many catalog lines continue with this move. */
  lines: number
}

// Positions are matched without move counters, so transpositions are found too.
const positionKey = (game: Chess) => game.fen().split(' ').slice(0, 4).join(' ')
const cleanSan = (san: string) => san.replace(/[!?]+$/, '')

interface Book {
  named: Map<string, Opening>
  next: Map<string, Map<string, Set<Opening>>>
  longest: number
}
let cache: Book | undefined
function book(): Book {
  if (cache) return cache
  const named: Book['named'] = new Map()
  const next: Book['next'] = new Map()
  let longest = 0
  for (const opening of openings) {
    const game = new Chess()
    for (const san of opening.moves) {
      const key = positionKey(game)
      const played = game.move(san).san
      const moves = next.get(key) ?? new Map<string, Set<Opening>>()
      next.set(key, moves.set(played, (moves.get(played) ?? new Set()).add(opening)))
    }
    named.set(positionKey(game), opening)
    longest = Math.max(longest, opening.moves.length)
  }
  return cache = { named, next, longest }
}

/** Finds the deepest named position in a game, with the ply at which it was reached. */
export function matchOpening(startFen: string, sanMoves: readonly string[]): { opening: Opening; ply: number } | null {
  if (startFen !== DEFAULT_POSITION) return null
  const { named, longest } = book()
  const game = new Chess()
  let match: { opening: Opening; ply: number } | null = null
  // A transposition can take a few plies longer than the catalog line.
  for (const [index, san] of sanMoves.slice(0, longest + 6).entries()) {
    try { game.move(cleanSan(san)) } catch { break }
    const opening = named.get(positionKey(game))
    if (opening) match = { opening, ply: index + 1 }
  }
  return match
}
export const identifyOpening = (startFen: string, sanMoves: readonly string[]): Opening | null =>
  matchOpening(startFen, sanMoves)?.opening ?? null

/** Catalog continuations from the standard starting position, most frequent in the catalog first. */
export function nextBookMoves(sanMoves: readonly string[] = []): BookMove[] {
  const { named, next } = book()
  const game = new Chess()
  try { for (const san of sanMoves) game.move(cleanSan(san)) } catch { return [] }
  const moves = [...next.get(positionKey(game)) ?? []]
  return moves.map(([san, lines]) => {
    const after = new Chess(game.fen())
    after.move(san)
    const opening = named.get(positionKey(after)) ?? [...lines].sort((a, b) => a.moves.length - b.moves.length)[0]
    return { san, opening, family: opening.family, lines: lines.size }
  }).sort((a, b) => b.lines - a.lines || a.san.localeCompare(b.san))
}

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[’']/g, '').toLowerCase()
const index = openings.map(opening => ({
  opening,
  name: normalize(opening.name),
  moves: normalize(opening.moves.join(' ')),
  text: normalize([opening.eco, opening.name, opening.plan, ...opening.ideas].join(' ')),
}))

/** Searches ECO codes, names, plans and move orders. An empty query returns the whole catalog. */
export function searchOpenings(query: string, limit = Infinity): Opening[] {
  const text = normalize(query).trim()
  const line = text.replace(/\d+\.(\.\.)?\s*/g, '').replace(/\s+/g, ' ').trim()
  const words = text.split(/\s+/).filter(Boolean)
  const scored = index.map(entry => {
    let score = 0
    if (!text) score = 1
    else if (normalize(entry.opening.eco) === text) score = 6
    else if (entry.name === text) score = 5
    else if (line && (entry.moves === line || entry.moves.startsWith(line + ' '))) score = 4
    else if (entry.name.startsWith(text)) score = 3
    else if (words.every(word => entry.name.includes(word))) score = 2
    else if (words.every(word => entry.text.includes(word))) score = 1
    return { opening: entry.opening, score }
  }).filter(entry => entry.score)
  if (text) scored.sort((a, b) => b.score - a.score || a.opening.moves.length - b.opening.moves.length)
  return scored.slice(0, limit).map(entry => entry.opening)
}
