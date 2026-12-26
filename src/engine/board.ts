import type { Square } from 'chess.js'
import { BISHOP, BLACK, KING, KNIGHT, PAWN, QUEEN, ROOK, WHITE, endgame, exchange, middlegame, phaseOf } from './pieces'

/*
 * A mutable 0x88 board (a1 = 0, h8 = 119) used by the search. chess.js remains the rules
 * authority for the app; its move generator is far too slow to search with.
 *
 * A move is packed into one integer: from | to << 7 | promotion << 14 | flags.
 */
export const EN_PASSANT = 1 << 17
export const CASTLE = 1 << 18
export const fromOf = (move: number) => move & 127
export const toOf = (move: number) => move >> 7 & 127
export const promotionOf = (move: number) => move >> 14 & 7

const letters = ' pnbrqk'
export const nameOf = (square: number) => `${'abcdefgh'[square & 7]}${(square >> 4) + 1}` as Square
const squareOf = (name: string) => 'abcdefgh'.indexOf(name[0]) + (Number(name[1]) - 1) * 16

export const knightSteps = [-33, -31, -18, -14, 14, 18, 31, 33]
export const kingSteps = [-17, -16, -15, -1, 1, 15, 16, 17]
/** Diagonals first, then straights. */
export const rays = [-17, -15, 15, 17, -16, -1, 1, 16]
const LIMIT = 8192

// Zobrist keys come from a fixed seed so hashes, and therefore searches, are reproducible.
let seed = 0x9e3779b9
function random32() {
  seed = seed + 0x6d2b79f5 | 0
  let value = Math.imul(seed ^ seed >>> 15, 1 | seed)
  value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value
  return value ^ value >>> 14
}
const keys = (size: number) => Int32Array.from({ length: size }, random32)
const pieceLow = keys(16 * 128), pieceHigh = keys(16 * 128)
const castleLow = keys(16), castleHigh = keys(16)
const passantLow = keys(8), passantHigh = keys(8)
const sideLow = random32(), sideHigh = random32()

/** Castling rights that survive a move touching each square. */
const keeps = new Uint8Array(128).fill(15)
keeps[0] = 13; keeps[4] = 12; keeps[7] = 14
keeps[112] = 7; keeps[116] = 3; keeps[119] = 11

export class Board {
  readonly squares = new Uint8Array(128)
  /** Occupied squares: White in 0-15, Black in 16-31. */
  readonly pieces = new Uint8Array(32)
  readonly counts = [0, 0]
  readonly kings = [0, 0]
  private readonly slots = new Uint8Array(128)
  side = WHITE
  castling = 0
  passant = -1
  quiet = 0
  number = 1
  low = 0
  high = 0
  pawns = 0
  mg = 0
  eg = 0
  phase = 0
  /** Half-moves played since the FEN; indexes the undo stacks below. */
  height = 0
  private readonly captured = new Uint8Array(LIMIT)
  private readonly states = new Int32Array(LIMIT)
  private readonly lows = new Int32Array(LIMIT)
  private readonly highs = new Int32Array(LIMIT)

  constructor(fen: string) {
    const [placement, side, castling, passant, quiet, number] = fen.split(' ')
    placement.split('/').forEach((row, index) => {
      let file = 0
      for (const char of row) {
        if (char >= '1' && char <= '8') { file += Number(char); continue }
        const type = letters.indexOf(char.toLowerCase())
        this.put(type | (char === char.toLowerCase() ? BLACK : WHITE), (7 - index) * 16 + file++)
      }
    })
    for (const char of castling ?? '-') this.castling |= { K: 1, Q: 2, k: 4, q: 8 }[char] ?? 0
    if (side === 'b') { this.side = BLACK; this.low ^= sideLow; this.high ^= sideHigh }
    this.low ^= castleLow[this.castling]
    this.high ^= castleHigh[this.castling]
    if (passant && passant !== '-') this.allowPassant(squareOf(passant))
    this.quiet = Number(quiet) || 0
    this.number = Number(number) || 1
  }

  private put(piece: number, square: number) {
    const color = piece >> 3
    const slot = color * 16 + this.counts[color]++
    this.squares[square] = piece
    this.pieces[slot] = square
    this.slots[square] = slot
    if ((piece & 7) === KING) this.kings[color] = square
    this.toggle(piece, square, 1)
  }
  private remove(square: number) {
    const piece = this.squares[square]
    const color = piece >> 3
    const slot = this.slots[square]
    const last = this.pieces[color * 16 + --this.counts[color]]
    this.pieces[slot] = last
    this.slots[last] = slot
    this.squares[square] = 0
    this.toggle(piece, square, -1)
  }
  private shift(from: number, to: number) {
    const piece = this.squares[from]
    this.toggle(piece, from, -1)
    this.squares[from] = 0
    this.squares[to] = piece
    const slot = this.slots[from]
    this.pieces[slot] = to
    this.slots[to] = slot
    if ((piece & 7) === KING) this.kings[piece >> 3] = to
    this.toggle(piece, to, 1)
  }
  private toggle(piece: number, square: number, sign: number) {
    const index = piece << 7 | square
    this.low ^= pieceLow[index]
    this.high ^= pieceHigh[index]
    if ((piece & 7) === PAWN) this.pawns ^= pieceLow[index]
    this.mg += sign * middlegame[index]
    this.eg += sign * endgame[index]
    this.phase += sign * phaseOf[piece & 7]
  }
  /** Records an en passant square only when a pawn of the side to move could use it. */
  private allowPassant(square: number) {
    const back = this.side === WHITE ? -16 : 16
    const pawn = PAWN | this.side
    const left = square + back - 1, right = square + back + 1
    if ((left & 0x88 || this.squares[left] !== pawn) && (right & 0x88 || this.squares[right] !== pawn)) return
    this.passant = square
    this.low ^= passantLow[square & 7]
    this.high ^= passantHigh[square & 7]
  }
  private clearPassant() {
    if (this.passant < 0) return
    this.low ^= passantLow[this.passant & 7]
    this.high ^= passantHigh[this.passant & 7]
    this.passant = -1
  }
  private save(captured: number) {
    const at = this.height++
    this.captured[at] = captured
    this.states[at] = this.castling | this.passant + 1 << 4 | this.quiet << 12
    this.lows[at] = this.low
    this.highs[at] = this.high
  }
  private flip() {
    this.side ^= BLACK
    this.low ^= sideLow
    this.high ^= sideHigh
  }

  /** Plays a pseudo-legal move. Returns false, leaving the board untouched, if it exposes the king. */
  make(move: number) {
    const from = move & 127, to = move >> 7 & 127, promotion = move >> 14 & 7
    const { side, squares } = this
    const piece = squares[from]
    const target = move & EN_PASSANT ? to + (side === WHITE ? -16 : 16) : to
    const captured = squares[target]
    this.save(captured)
    this.clearPassant()
    if (captured) this.remove(target)
    this.shift(from, to)
    if (promotion) { this.remove(to); this.put(promotion | side, to) }
    if (move & CASTLE) this.shift(to > from ? to + 1 : to - 2, to > from ? to - 1 : to + 1)
    const castling = this.castling & keeps[from] & keeps[to]
    if (castling !== this.castling) {
      this.low ^= castleLow[this.castling] ^ castleLow[castling]
      this.high ^= castleHigh[this.castling] ^ castleHigh[castling]
      this.castling = castling
    }
    const pawn = (piece & 7) === PAWN
    this.quiet = captured || pawn ? 0 : this.quiet + 1
    if (side === BLACK) this.number++
    this.flip()
    if (pawn && Math.abs(to - from) === 32) this.allowPassant(from + to >> 1)
    if (this.attacked(this.kings[side >> 3], side ^ BLACK)) { this.unmake(move); return false }
    return true
  }
  unmake(move: number) {
    const from = move & 127, to = move >> 7 & 127
    const at = --this.height
    this.side ^= BLACK
    const { side } = this
    if (side === BLACK) this.number--
    if (move & CASTLE) this.shift(to > from ? to - 1 : to + 1, to > from ? to + 1 : to - 2)
    if (move >> 14 & 7) { this.remove(to); this.put(PAWN | side, to) }
    this.shift(to, from)
    const captured = this.captured[at]
    if (captured) this.put(captured, move & EN_PASSANT ? to + (side === WHITE ? -16 : 16) : to)
    this.restore(at)
  }
  makeNull() {
    this.save(0)
    this.clearPassant()
    this.quiet++
    this.flip()
  }
  unmakeNull() {
    this.side ^= BLACK
    this.restore(--this.height)
  }
  private restore(at: number) {
    const state = this.states[at]
    this.castling = state & 15
    this.passant = (state >> 4 & 255) - 1
    this.quiet = state >> 12
    this.low = this.lows[at]
    this.high = this.highs[at]
  }

  attacked(square: number, by: number) {
    const { squares } = this
    const back = by === WHITE ? -16 : 16
    let from = square + back - 1
    if (!(from & 0x88) && squares[from] === (PAWN | by)) return true
    from = square + back + 1
    if (!(from & 0x88) && squares[from] === (PAWN | by)) return true
    for (let index = 0; index < 8; index++) {
      from = square + knightSteps[index]
      if (!(from & 0x88) && squares[from] === (KNIGHT | by)) return true
      const step = rays[index]
      from = square + step
      if (from & 0x88) continue
      if (squares[from] === (KING | by)) return true
      while (!(from & 0x88)) {
        const piece = squares[from]
        if (piece) {
          if (piece === (QUEEN | by) || piece === ((index < 4 ? BISHOP : ROOK) | by)) return true
          break
        }
        from += step
      }
    }
    return false
  }
  inCheck() { return this.attacked(this.kings[this.side >> 3], this.side ^ BLACK) }

  /** Writes pseudo-legal moves into `out` from `start` and returns the end index. */
  generate(out: Int32Array | number[], start: number, tactical = false) {
    const { squares, side } = this
    const enemy = side ^ BLACK
    let end = start
    const first = side * 2, last = first + this.counts[side >> 3]
    for (let slot = first; slot < last; slot++) {
      const from = this.pieces[slot]
      const type = squares[from] & 7
      if (type === PAWN) {
        const step = side === WHITE ? 16 : -16
        const rank = from >> 4
        const promotes = rank === (side === WHITE ? 6 : 1)
        const one = from + step
        if (!squares[one]) {
          if (promotes) {
            for (let promotion = QUEEN; promotion >= (tactical ? QUEEN : KNIGHT); promotion--) out[end++] = from | one << 7 | promotion << 14
          } else if (!tactical) {
            out[end++] = from | one << 7
            if (rank === (side === WHITE ? 1 : 6) && !squares[one + step]) out[end++] = from | one + step << 7
          }
        }
        for (let sideways = -1; sideways <= 1; sideways += 2) {
          const to = one + sideways
          if (to & 0x88) continue
          if (squares[to] && (squares[to] & BLACK) === enemy) {
            if (promotes) for (let promotion = QUEEN; promotion >= (tactical ? QUEEN : KNIGHT); promotion--) out[end++] = from | to << 7 | promotion << 14
            else out[end++] = from | to << 7
          } else if (to === this.passant) out[end++] = from | to << 7 | EN_PASSANT
        }
        continue
      }
      if (type === KNIGHT || type === KING) {
        const steps = type === KNIGHT ? knightSteps : kingSteps
        for (let index = 0; index < 8; index++) {
          const to = from + steps[index]
          if (to & 0x88) continue
          const target = squares[to]
          if (target ? (target & BLACK) === enemy : !tactical) out[end++] = from | to << 7
        }
        if (type === KING && !tactical) end = this.castles(out, end, from)
        continue
      }
      for (let index = type === ROOK ? 4 : 0; index < (type === BISHOP ? 4 : 8); index++) {
        const step = rays[index]
        for (let to = from + step; !(to & 0x88); to += step) {
          const target = squares[to]
          if (!target) { if (!tactical) out[end++] = from | to << 7; continue }
          if ((target & BLACK) === enemy) out[end++] = from | to << 7
          break
        }
      }
    }
    return end
  }
  private castles(out: Int32Array | number[], end: number, king: number) {
    const { squares, side } = this
    const rights = side === WHITE ? this.castling : this.castling >> 2
    if (!(rights & 3) || king !== (side === WHITE ? 4 : 116)) return end
    const enemy = side ^ BLACK
    if (this.attacked(king, enemy)) return end
    if (rights & 1 && !squares[king + 1] && !squares[king + 2] && !this.attacked(king + 1, enemy)) out[end++] = king | king + 2 << 7 | CASTLE
    if (rights & 2 && !squares[king - 1] && !squares[king - 2] && !squares[king - 3] && !this.attacked(king - 1, enemy)) out[end++] = king | king - 2 << 7 | CASTLE
    return end
  }
  legalMoves() {
    const moves: number[] = []
    this.generate(moves, 0)
    return moves.filter(move => {
      if (!this.make(move)) return false
      this.unmake(move)
      return true
    })
  }

  /** How many earlier positions match this one, looking back no further than the last irreversible move. */
  repetitions(since = 0) {
    let count = 0
    const oldest = Math.max(since, this.height - this.quiet)
    for (let at = this.height - 4; at >= oldest; at -= 2) if (this.lows[at] === this.low && this.highs[at] === this.high) count++
    return count
  }
  insufficientMaterial() {
    const total = this.counts[0] + this.counts[1]
    // Cheap exit: any pawn, rook or queen can still mate.
    if (this.pawns || this.phase > total - 2) return false
    if (total <= 3) return true
    let shade = -1
    for (let color = 0; color < 2; color++) for (let index = 0; index < this.counts[color]; index++) {
      const square = this.pieces[color * 16 + index]
      const type = this.squares[square] & 7
      if (type === KING) continue
      const tint = (square >> 4) + square & 1
      if (type !== BISHOP || shade >= 0 && shade !== tint) return false
      shade = tint
    }
    return true
  }

  private leastAttacker(square: number, by: number) {
    const { squares } = this
    const back = by === WHITE ? -16 : 16
    for (let sideways = -1; sideways <= 1; sideways += 2) {
      const from = square + back + sideways
      if (!(from & 0x88) && squares[from] === (PAWN | by)) return from
    }
    for (let index = 0; index < 8; index++) {
      const from = square + knightSteps[index]
      if (!(from & 0x88) && squares[from] === (KNIGHT | by)) return from
    }
    let best = -1, cost = 7
    for (let index = 0; index < 8; index++) {
      const step = rays[index]
      for (let from = square + step, near = true; !(from & 0x88); from += step, near = false) {
        const piece = squares[from]
        if (!piece) continue
        const type = piece & 7
        if ((piece & BLACK) === by && type < cost && (type === QUEEN || type === (index < 4 ? BISHOP : ROOK) || type === KING && near)) {
          best = from
          cost = type
        }
        break
      }
    }
    return best
  }
  /** Static exchange evaluation: material won by `move` after best recaptures on its target square. */
  see(move: number) {
    const { squares } = this
    const from = move & 127, to = move >> 7 & 127
    const lifted: number[] = []
    const lift = (square: number) => { lifted.push(square, squares[square]); squares[square] = 0 }
    const gains = [move & EN_PASSANT ? exchange[PAWN] : exchange[squares[to] & 7]]
    let standing = exchange[squares[from] & 7]
    if (move >> 14 & 7) {
      standing = exchange[move >> 14 & 7]
      gains[0] += standing - exchange[PAWN]
    }
    let side = this.side ^ BLACK
    lift(from)
    if (move & EN_PASSANT) lift(to + (this.side === WHITE ? -16 : 16))
    for (;;) {
      const next = this.leastAttacker(to, side)
      if (next < 0) break
      const value = exchange[squares[next] & 7]
      lift(next)
      if (value === exchange[KING] && this.leastAttacker(to, side ^ BLACK) >= 0) break
      gains.push(standing - gains[gains.length - 1])
      standing = value
      side ^= BLACK
    }
    for (let index = lifted.length - 2; index >= 0; index -= 2) squares[lifted[index]] = lifted[index + 1]
    for (let index = gains.length - 1; index > 0; index--) gains[index - 1] = -Math.max(-gains[index - 1], gains[index])
    return gains[0]
  }

  find(move: { from: string; to: string; promotion?: string }) {
    const from = squareOf(move.from), to = squareOf(move.to)
    const promotion = move.promotion ? letters.indexOf(move.promotion) : 0
    return this.legalMoves().find(other => fromOf(other) === from && toOf(other) === to && promotionOf(other) === promotion)
  }
  isCapture(move: number) { return this.squares[toOf(move)] > 0 || (move & EN_PASSANT) > 0 }
  san(move: number) {
    const from = fromOf(move), to = toOf(move), promotion = promotionOf(move)
    const type = this.squares[from] & 7
    const capture = this.isCapture(move)
    let text: string
    if (move & CASTLE) text = to > from ? 'O-O' : 'O-O-O'
    else if (type === PAWN) text = `${capture ? nameOf(from)[0] + 'x' : ''}${nameOf(to)}${promotion ? '=' + letters[promotion].toUpperCase() : ''}`
    else {
      const rivals = type === KING ? [] : this.legalMoves().filter(other => toOf(other) === to && fromOf(other) !== from && (this.squares[fromOf(other)] & 7) === type)
      const file = rivals.some(other => (fromOf(other) & 7) === (from & 7))
      const rank = rivals.some(other => fromOf(other) >> 4 === from >> 4)
      const name = nameOf(from)
      const hint = !rivals.length ? '' : !file ? name[0] : !rank ? name[1] : name
      text = `${letters[type].toUpperCase()}${hint}${capture ? 'x' : ''}${nameOf(to)}`
    }
    if (!this.make(move)) return text
    const suffix = this.inCheck() ? this.legalMoves().length ? '+' : '#' : ''
    this.unmake(move)
    return text + suffix
  }
}

export const wire = (move: number) => ({
  from: nameOf(fromOf(move)), to: nameOf(toOf(move)), promotion: promotionOf(move) ? letters[promotionOf(move)] : undefined,
})
export const uci = (move: number) => nameOf(fromOf(move)) + nameOf(toOf(move)) + (promotionOf(move) ? letters[promotionOf(move)] : '')
