import { beforeEach, describe, expect, test } from 'bun:test'
import { Chess } from 'chess.js'
import { filterGames, libraryEntry, libraryLimit, libraryStats, openLibraryGame, outcomeOf, useLibrary, type LibraryGame } from '@/store/library'
import { defaultSetup, useGame } from '@/store/game'
import { presets } from '@/utils/clock'

const entry = (id: number, extra: Partial<LibraryGame> = {}): LibraryGame => ({
  id: String(id), date: new Date(Date.UTC(2026, 0, 1, 0, id)).toISOString(), mode: 'bot', white: 'You', black: 'Atlas', human: 'w',
  bot: { name: 'Atlas', rating: 900 }, timeControl: '5+0', result: '1-0', termination: 'Checkmate', moves: 20, pgn: '1. e4 *', ...extra,
})
const finished = (human: 'w' | 'b' = 'b') => {
  const game = new Chess()
  for (const san of ['f3', 'e5', 'g4', 'Qh4#']) game.move(san)
  const history = game.history({ verbose: true })
  return { start: history[0].before, history, setup: { ...defaultSetup, preset: presets[2] }, human, result: { title: 'Checkmate', winner: 'b' as const }, game }
}

describe('game library', () => {
  beforeEach(() => useLibrary.getState().clear())

  test('builds an entry with a loadable PGN', () => {
    const built = libraryEntry(finished(), { id: 'a', accuracy: { w: 20, b: 99 } })
    expect(built).toMatchObject({ mode: 'bot', white: defaultSetup.bot.name, black: 'You', result: '0-1', moves: 2, timeControl: '3+2', accuracy: { w: 20, b: 99 } })
    expect(built && outcomeOf(built)).toBe('win')
    const loaded = new Chess()
    loaded.loadPgn(built?.pgn ?? '')
    expect(loaded.isCheckmate()).toBe(true)
    expect(loaded.getHeaders()).toMatchObject({ Result: '0-1', TimeControl: '180+2', Black: 'You' })
  })
  test('skips analysis, unfinished and empty games', () => {
    const game = finished()
    expect(libraryEntry({ ...game, setup: { ...game.setup, mode: 'analysis' } }, { id: 'a' })).toBeNull()
    expect(libraryEntry({ ...game, result: null }, { id: 'a' })).toBeNull()
    expect(libraryEntry({ ...game, history: [] }, { id: 'a' })).toBeNull()
  })
  test('updates by ID, keeps newest first and stays within its limit', () => {
    const { save } = useLibrary.getState()
    save(entry(1, { accuracy: { w: 90, b: 80 } }))
    save(entry(1))
    expect(useLibrary.getState().games).toHaveLength(1)
    expect(useLibrary.getState().games[0].accuracy).toEqual({ w: 90, b: 80 })
    for (let id = 2; id <= libraryLimit + 5; id++) save(entry(id))
    const { games } = useLibrary.getState()
    expect(games).toHaveLength(libraryLimit)
    expect(games[0].id).toBe(String(libraryLimit + 5))
    useLibrary.getState().remove(games[0].id)
    expect(useLibrary.getState().games).toHaveLength(libraryLimit - 1)
  })
  test('counts records and streaks from bot games only', () => {
    const games = [
      entry(5, { mode: 'local', result: '0-1', human: undefined, bot: undefined }), entry(4), entry(3, { human: 'b', result: '0-1' }),
      entry(2, { result: '1/2-1/2' }), entry(1, { result: '0-1' }),
    ]
    expect(libraryStats(games)).toMatchObject({ games: 5, rated: 4, win: 2, draw: 1, loss: 1, streak: { outcome: 'win', length: 2 } })
    expect(libraryStats([]).streak).toBeNull()
    expect(filterGames(games, 'win').map(game => game.id)).toEqual(['4', '3'])
    expect(filterGames(games, 'local')).toHaveLength(1)
    expect(filterGames([entry(1, { opening: { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation' } }), entry(2)], 'all', 'najdorf atlas')).toHaveLength(1)
  })
  test('opens a saved game in analysis from the player’s side', () => {
    const built = libraryEntry(finished(), { id: 'a' })
    if (!built) throw new Error('No entry')
    openLibraryGame(built)
    expect(useGame.getState()).toMatchObject({ orientation: 'b', cursor: 4, setup: { mode: 'analysis' } })
  })
})
