import { ScanLine, UserRound } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { PieceSymbol } from 'chess.js'
import { bots, type Bot as BotProfile } from '@/engine/bots'
import { Piece } from '@/components/pieces/Piece'

/* Bots climb the ranks: the stronger the bot, the more valuable its piece. */
const ranks: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q']
export function Avatar({ bot, analysis = false }: { bot?: BotProfile; analysis?: boolean }) {
  if (bot) {
    const rank = ranks[Math.floor(bots.findIndex(other => other.name === bot.name) / bots.length * ranks.length)] ?? 'p'
    return <span className="avatar bot-avatar" style={{ '--avatar-color': bot.color } as CSSProperties}><Piece type={rank} color="w" tint /></span>
  }
  const Icon = analysis ? ScanLine : UserRound
  return <span className="avatar"><Icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>
}
