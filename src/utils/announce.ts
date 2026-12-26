import type { Move } from 'chess.js'
import { pieceNames } from './chess'

const spoken = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight' }
type Letter = keyof typeof spoken
export interface MoveDetails {
  color?: 'w' | 'b'
  captured?: keyof typeof pieceNames
  enPassant?: boolean
}
const pattern = /^([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=?([QRBN]))?$/

/** Turns SAN such as `Nbxd7+` into "Knight on b takes d7, check". Unrecognized text is returned unchanged. */
export function announceSan(san: string, { color, captured, enPassant }: MoveDetails = {}) {
  const text = san.trim()
  const annotated = text.replace(/\s*e\.?p\.?/, '').replace(/[!?]+$/, '')
  const passing = enPassant || /e\.?p\.?/.test(text)
  const ending = annotated.endsWith('#') ? ', checkmate' : /\+$/.test(annotated) ? ', check' : ''
  const move = annotated.replace(/[+#]+$/, '')
  let phrase: string
  if (/^[O0]-[O0]-[O0]$/.test(move)) phrase = 'Castles queenside'
  else if (/^[O0]-[O0]$/.test(move)) phrase = 'Castles kingside'
  else {
    const match = pattern.exec(move)
    if (!match) return text
    const [, piece, file, rank, takes, target, promotion] = match
    const origin = file ? ` on ${file}${rank ?? ''}` : rank ? ` on rank ${rank}` : ''
    const action = !takes ? 'to' : captured ? `takes ${pieceNames[captured]} on` : 'takes'
    phrase = `${piece ? spoken[piece as Letter] : 'Pawn'}${origin} ${action} ${target}`
      + (passing ? ' en passant' : '')
      + (promotion ? `, promotes to ${spoken[promotion as Letter]}` : '')
  }
  return `${color ? `${color === 'w' ? 'White' : 'Black'}: ` : ''}${phrase}${ending}`
}
export const announceMove = (move: Pick<Move, 'san' | 'color' | 'captured' | 'flags'>) =>
  announceSan(move.san, { color: move.color, captured: move.captured, enPassant: move.flags.includes('e') })
