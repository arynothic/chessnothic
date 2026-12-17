import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' })
export const metadata: Metadata = {
  title: process.env.CHESSNOTHIC_TITLE || 'Chessnothic',
  description: 'Play chess locally, challenge a computer opponent, or explore positions on an analysis board.',
}
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={inter.variable}><body>{children}</body></html>
}
