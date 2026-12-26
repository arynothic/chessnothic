import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' })
const mono = Geist_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-clock' })
export const metadata: Metadata = {
  title: process.env.CHESSNOTHIC_TITLE || 'Chessnothic',
  description: 'Play chess locally, challenge a computer opponent, or explore positions on an analysis board.',
}
export const viewport: Viewport = { themeColor: '#0d0e12', colorScheme: 'dark', viewportFit: 'cover' }
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${inter.variable} ${mono.variable}`}><body>{children}</body></html>
}
