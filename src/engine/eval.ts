import { type Board, kingSteps, knightSteps, rays } from './board'
import { BISHOP, BLACK, KING, KNIGHT, PAWN, ROOK, WHITE } from './pieces'

// Bonuses by relative rank for passed pawns; the piece-square tables already reward advancement.
const passedMg = [0, 0, 0, 5, 12, 25, 40, 0]
const passedEg = [0, 5, 10, 22, 42, 70, 110, 0]
const mobilityMg = [0, 0, 4, 4, 2, 1, 0]
const mobilityEg = [0, 0, 3, 4, 4, 3, 0]
const mobilityMid = [0, 0, 4, 6, 7, 13, 0]
/** Weight of each piece type bearing on squares around the enemy king. */
const threat = [0, 0, 2, 2, 3, 4, 0]
const distance = (a: number, b: number) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 4) - (b >> 4)))
/** Whether two squares touch, indexed by their 0x88 difference plus 128. */
const touching = new Uint8Array(256)
for (const step of [0, ...kingSteps]) touching[step + 128] = 1
const edge = (square: number) => Math.max(3 - (square & 7), (square & 7) - 4) + Math.max(3 - (square >> 4), (square >> 4) - 4)

const PAWN_SLOTS = 1 << 14
const pawnKeys = new Int32Array(PAWN_SLOTS)
const pawnMg = new Int16Array(PAWN_SLOTS)
const pawnEg = new Int16Array(PAWN_SLOTS)
/** Files containing White pawns in bits 0-7 and Black pawns in bits 8-15. */
const pawnFiles = new Uint16Array(PAWN_SLOTS)
const counts = [new Int8Array(10), new Int8Array(10)]
/** Per file (offset by one): the pawn furthest from promotion, as a relative rank. */
const rearmost = [new Int8Array(10), new Int8Array(10)]

function pawnSlot(board: Board) {
  const key = board.pawns
  const slot = key & PAWN_SLOTS - 1
  // Key 0 means no pawns, which matches the arrays' initial contents.
  if (pawnKeys[slot] === key) return slot
  let mg = 0, eg = 0, files = 0
  for (let color = 0; color < 2; color++) {
    counts[color].fill(0)
    rearmost[color].fill(8)
    for (let index = 0; index < board.counts[color]; index++) {
      const square = board.pieces[color * 16 + index]
      if ((board.squares[square] & 7) !== PAWN) continue
      const file = (square & 7) + 1, rank = color ? 7 - (square >> 4) : square >> 4
      counts[color][file]++
      rearmost[color][file] = Math.min(rearmost[color][file], rank)
      files |= 1 << file - 1 + color * 8
    }
  }
  for (let color = 0; color < 2; color++) {
    const sign = color ? -1 : 1
    const own = counts[color], enemy = rearmost[1 - color]
    for (let index = 0; index < board.counts[color]; index++) {
      const square = board.pieces[color * 16 + index]
      if ((board.squares[square] & 7) !== PAWN) continue
      const file = (square & 7) + 1, rank = color ? 7 - (square >> 4) : square >> 4
      if (own[file] > 1) { mg -= sign * 5; eg -= sign * 11 }
      if (!own[file - 1] && !own[file + 1]) { mg -= sign * 11; eg -= sign * 9 }
      // An enemy pawn on relative rank r stands on our rank 7 - r; it stops us only from ahead.
      if (7 - enemy[file - 1] <= rank && 7 - enemy[file] <= rank && 7 - enemy[file + 1] <= rank) {
        mg += sign * passedMg[rank]
        eg += sign * passedEg[rank]
      }
    }
  }
  pawnKeys[slot] = key
  pawnMg[slot] = mg
  pawnEg[slot] = eg
  pawnFiles[slot] = files
  return slot
}

/** Tapered static evaluation in centipawns from White's point of view. */
export function evaluateBoard(board: Board) {
  const { squares, pieces } = board
  const slot = pawnSlot(board)
  const files = pawnFiles[slot]
  let mg = board.mg + pawnMg[slot]
  let eg = board.eg + pawnEg[slot]
  for (let color = 0; color < 2; color++) {
    const sign = color ? -1 : 1
    const side = color ? BLACK : WHITE
    const enemyKing = board.kings[1 - color]
    const ownFiles = files >> color * 8 & 255, enemyFiles = files >> (1 - color) * 8 & 255
    let bishops = 0, attackers = 0, pressure = 0
    for (let index = 0; index < board.counts[color]; index++) {
      const square = pieces[color * 16 + index]
      const type = squares[square] & 7
      if (type === PAWN || type === KING) continue
      let mobility = 0, contacts = 0
      if (type === KNIGHT) {
        for (let step = 0; step < 8; step++) {
          const to = square + knightSteps[step]
          if (to & 0x88) continue
          const target = squares[to]
          if (!target || (target & BLACK) !== side) mobility++
          if (touching[to - enemyKing + 128]) contacts++
        }
      } else {
        if (type === BISHOP) bishops++
        for (let ray = type === ROOK ? 4 : 0; ray < (type === BISHOP ? 4 : 8); ray++) {
          const step = rays[ray]
          for (let to = square + step; !(to & 0x88); to += step) {
            const target = squares[to]
            if (touching[to - enemyKing + 128]) contacts++
            if (!target) { mobility++; continue }
            if ((target & BLACK) !== side) mobility++
            break
          }
        }
        if (type === ROOK && !(ownFiles >> (square & 7) & 1)) {
          const open = !(enemyFiles >> (square & 7) & 1)
          mg += sign * (open ? 24 : 12)
          eg += sign * (open ? 10 : 6)
        }
      }
      mg += sign * mobilityMg[type] * (mobility - mobilityMid[type])
      eg += sign * mobilityEg[type] * (mobility - mobilityMid[type])
      if (contacts) { attackers++; pressure += threat[type] * contacts }
    }
    if (bishops > 1) { mg += sign * 24; eg += sign * 42 }
    if (attackers > 1) mg += sign * Math.min(220, pressure * pressure >> 1)

    // Pawn shield: missing cover and open files in front of our own king.
    const king = board.kings[color]
    const forward = color ? -16 : 16
    for (let file = -1; file <= 1; file++) {
      const near = king + forward + file
      if (near & 0x88) continue
      const column = near & 7
      if (squares[near] === (PAWN | side)) mg += sign * 8
      else if (!(near + forward & 0x88) && squares[near + forward] === (PAWN | side)) mg += sign * 3
      else if (!(ownFiles >> column & 1)) mg -= sign * (enemyFiles >> column & 1 ? 12 : 20)
    }
    // With a bare enemy king, drive it to the edge and bring our own king closer.
    if (board.counts[1 - color] === 1 && board.counts[color] > 1) {
      eg += sign * (12 * edge(enemyKing) + 6 * (7 - distance(king, enemyKing)))
    }
  }
  const phase = Math.min(24, board.phase)
  return Math.trunc((mg * phase + eg * (24 - phase)) / 24)
}
