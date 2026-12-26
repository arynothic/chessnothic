import { Board, CASTLE, nameOf, toOf } from './board'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** Curated main lines: name, popularity weight, moves. Shared prefixes accumulate weight. */
const lines: [name: string, weight: number, moves: string][] = [
  ['Ruy Lopez: Closed', 5, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3'],
  ['Ruy Lopez: Marshall Attack', 2, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5'],
  ['Ruy Lopez: Open', 2, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5 dxe5 Be6'],
  ['Ruy Lopez: Exchange', 2, 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5'],
  ['Ruy Lopez: Berlin Defense', 3, 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8'],
  ['Ruy Lopez: Berlin, Anti-Berlin', 2, 'e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Bc5 c3 O-O O-O d6'],
  ['Italian Game: Giuoco Pianissimo', 5, 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6'],
  ['Italian Game: Giuoco Piano', 2, 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5'],
  ['Italian Game: Evans Gambit', 2, 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O'],
  ['Italian Game: Two Knights Defense', 3, 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6'],
  ['Italian Game: Two Knights, Polerio', 2, 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6'],
  ['Scotch Game: Schmidt Variation', 2, 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5'],
  ['Scotch Game: Classical', 2, 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7'],
  ['Four Knights Game', 2, 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6'],
  ['Petrov Defense', 2, 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7'],
  ['Philidor Defense', 1, 'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O'],
  ['Vienna Game', 2, 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O'],
  ['King’s Gambit: Accepted', 1, 'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6'],
  ['King’s Gambit: Declined', 1, 'e4 e5 f4 Bc5 Nf3 d6 c3 Nf6 d4 exd4 cxd4 Bb4+'],
  ['Bishop’s Opening', 1, 'e4 e5 Bc4 Nf6 d3 c6 Nf3 d5 Bb3 Bd6'],
  ['Sicilian Defense: Najdorf', 5, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7'],
  ['Sicilian Defense: Najdorf, Bg5', 2, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7'],
  ['Sicilian Defense: Dragon', 2, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6'],
  ['Sicilian Defense: Classical', 2, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5 e6 Qd2 a6 O-O-O'],
  ['Sicilian Defense: Sveshnikov', 3, 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5'],
  ['Sicilian Defense: Accelerated Dragon', 2, 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 c4 Bg7 Be3 Nf6 Nc3 O-O'],
  ['Sicilian Defense: Rossolimo', 2, 'e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 Re1 e5'],
  ['Sicilian Defense: Taimanov', 2, 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Qd2 Nf6'],
  ['Sicilian Defense: Kan', 1, 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3 Nf6 O-O Qc7'],
  ['Sicilian Defense: Alapin', 2, 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6'],
  ['Sicilian Defense: Closed', 1, 'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 Be3'],
  ['French Defense: Winawer', 3, 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7'],
  ['French Defense: Classical', 2, 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7'],
  ['French Defense: Tarrasch', 2, 'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 Ne2 cxd4 cxd4 f6'],
  ['French Defense: Advance', 2, 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4'],
  ['French Defense: Exchange', 1, 'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O'],
  ['Caro-Kann Defense: Classical', 3, 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7'],
  ['Caro-Kann Defense: Advance', 3, 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Nd7'],
  ['Caro-Kann Defense: Panov Attack', 2, 'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Bb4'],
  ['Caro-Kann Defense: Exchange', 1, 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4'],
  ['Scandinavian Defense', 2, 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5'],
  ['Scandinavian Defense: Modern', 1, 'e4 d5 exd5 Nf6 d4 Nxd5 Nf3 g6 c4 Nb6'],
  ['Pirc Defense', 1, 'e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bd3 Na6'],
  ['Modern Defense', 1, 'e4 g6 d4 Bg7 Nc3 d6 Be3 a6 Qd2 b5'],
  ['Alekhine Defense', 1, 'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O Be7'],
  ['Queen’s Gambit Declined: Orthodox', 4, 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6'],
  ['Queen’s Gambit Declined: Exchange', 2, 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3 Be7 Bd3 O-O'],
  ['Queen’s Gambit Declined: Bf4', 2, 'd4 Nf6 c4 e6 Nf3 d5 Nc3 Be7 Bf4 O-O e3 c5'],
  ['Queen’s Gambit Declined: Tarrasch', 1, 'd4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7'],
  ['Queen’s Gambit Accepted', 2, 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6'],
  ['Slav Defense', 3, 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4'],
  ['Semi-Slav Defense', 3, 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5'],
  ['London System', 4, 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6'],
  ['London System: Indian Setup', 2, 'd4 Nf6 Bf4 g6 Nc3 d5 e3 Bg7 h4'],
  ['Colle System', 1, 'd4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6 Nbd2 Bd6'],
  ['King’s Indian Defense: Classical', 3, 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7'],
  ['King’s Indian Defense: Sämisch', 1, 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5'],
  ['Grünfeld Defense', 2, 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5'],
  ['Nimzo-Indian Defense: Rubinstein', 3, 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O'],
  ['Nimzo-Indian Defense: Classical', 2, 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6'],
  ['Queen’s Indian Defense', 2, 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+ Bd2 Be7'],
  ['Catalan Opening', 2, 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6'],
  ['Modern Benoni', 1, 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6'],
  ['Benko Gambit', 1, 'd4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 Bxa6'],
  ['Dutch Defense: Leningrad', 1, 'd4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O c4 d6'],
  ['English Opening: Reversed Sicilian', 2, 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6'],
  ['English Opening: Symmetrical', 2, 'c4 c5 Nf3 Nf6 Nc3 Nc6 g3 g6 Bg2 Bg7 O-O O-O'],
  ['Réti Opening', 2, 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O'],
  ['Réti Opening: Anglo-Slav', 1, 'Nf3 d5 c4 c6 b3 Nf6 Bb2 Bg4'],
]

interface Entry { weight: number; names: string[] }
let book: Map<string, Map<number, Entry>> | undefined
const keyOf = (board: Board) => `${board.low}:${board.high}`

/** The book is keyed by position, so transpositions are recognised. Built once, on first use. */
function open() {
  if (book) return book
  book = new Map()
  for (const [name, weight, text] of lines) {
    const board = new Board(START)
    for (const san of text.split(' ')) {
      // Compare destinations first: writing SAN for every legal move is slow.
      const target = san.match(/[a-h][1-8](?=[+#]?$)/)?.[0]
      const move = board.legalMoves().find(candidate => (target ? nameOf(toOf(candidate)) === target : candidate & CASTLE) && board.san(candidate) === san)
      if (!move) throw new Error(`Bad book move ${san} in ${name}`)
      const key = keyOf(board)
      const moves = book.get(key) ?? new Map<number, Entry>()
      const entry = moves.get(move) ?? { weight: 0, names: [] }
      entry.weight += weight
      entry.names.push(name)
      moves.set(move, entry)
      book.set(key, moves)
      board.make(move)
    }
  }
  return book
}
export interface BookMove { move: number; weight: number; names: string[] }
export function bookMoves(board: Board): BookMove[] {
  return [...open().get(keyOf(board)) ?? []].map(([move, entry]) => ({ move, ...entry }))
}
/** Weighted random book move; lines whose name contains a preferred opening are five times likelier. */
export function pickBookMove(board: Board, preferred: readonly string[] = [], random = Math.random) {
  const options = bookMoves(board).map(({ move, weight, names }) => ({
    move, weight: weight * (names.some(name => preferred.some(wanted => name.includes(wanted))) ? 5 : 1),
  }))
  let roll = random() * options.reduce((sum, { weight }) => sum + weight, 0)
  return options.find(({ weight }) => (roll -= weight) < 0)?.move ?? null
}
export const bookLines = lines.map(([name, , moves]) => ({ name, moves: moves.split(' ') }))
