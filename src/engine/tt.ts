export const EXACT = 1
export const LOWER = 2
export const UPPER = 3
const MATE_ZONE = 29000

/**
 * Fixed-size transposition table in typed arrays (16 bytes per entry). Each slot verifies
 * the full 64-bit key, so a different position can never be mistaken for a hit in practice.
 */
export class TranspositionTable {
  private readonly mask: number
  private readonly lows: Int32Array
  private readonly highs: Int32Array
  private readonly moves: Int32Array
  private readonly scores: Int16Array
  private readonly depths: Int8Array
  /** Bound in the low two bits, search generation above. */
  private readonly marks: Uint8Array
  private generation = 0

  constructor(bits = 18) {
    const size = 1 << bits
    this.mask = size - 1
    this.lows = new Int32Array(size)
    this.highs = new Int32Array(size)
    this.moves = new Int32Array(size)
    this.scores = new Int16Array(size)
    this.depths = new Int8Array(size)
    this.marks = new Uint8Array(size)
  }
  get size() { return this.mask + 1 }
  /** Marks older entries as replaceable without discarding them. */
  age() { this.generation = this.generation + 1 & 63 }
  clear() { this.marks.fill(0) }
  /** Slot holding this position, or -1. */
  find(low: number, high: number) {
    const slot = low & this.mask
    return this.marks[slot] && this.lows[slot] === low && this.highs[slot] === high ? slot : -1
  }
  move(slot: number) { return this.moves[slot] }
  depth(slot: number) { return this.depths[slot] }
  bound(slot: number) { return this.marks[slot] & 3 }
  /** Mate scores are stored relative to the node and returned relative to the root. */
  score(slot: number, ply: number) {
    const score = this.scores[slot]
    return score > MATE_ZONE ? score - ply : score < -MATE_ZONE ? score + ply : score
  }
  store(low: number, high: number, move: number, score: number, depth: number, bound: number, ply: number) {
    const slot = low & this.mask
    const mark = this.marks[slot]
    const same = this.lows[slot] === low && this.highs[slot] === high
    if (mark && mark >> 2 === this.generation && depth < this.depths[slot] - (same ? 2 : 0) && bound !== EXACT) return
    if (move || !same) this.moves[slot] = move
    this.lows[slot] = low
    this.highs[slot] = high
    this.scores[slot] = score > MATE_ZONE ? score + ply : score < -MATE_ZONE ? score - ply : score
    this.depths[slot] = depth
    this.marks[slot] = this.generation << 2 | bound
  }
}
