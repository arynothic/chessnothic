import { Bot, UserRound, ScanLine } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { Bot as BotProfile } from '@/engine/bots'
export function Avatar({ bot, analysis = false }: { bot?: BotProfile; analysis?: boolean }) {
  const Icon = bot ? Bot : analysis ? ScanLine : UserRound
  return <span className={`avatar ${bot ? 'bot-avatar' : ''}`} style={bot ? { '--avatar-color': bot.color } as CSSProperties : undefined}><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
}
