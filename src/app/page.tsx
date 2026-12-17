import { Workspace } from '@/components/Workspace'
import { readGame } from '@/utils/chess'

export default async function Home({ searchParams }: { searchParams: Promise<{ fen?: string | string[] }> }) {
  const { fen } = await searchParams
  let initialFen: string | undefined
  let initialError = ''
  if (typeof fen === 'string') {
    try { initialFen = readGame(fen, 'FEN').fen() }
    catch (error) { initialError = error instanceof Error ? error.message : 'Invalid FEN in link.' }
  }
  return <Workspace title={process.env.CHESSNOTHIC_TITLE || 'Chessnothic'} initialFen={initialFen} initialError={initialError} />
}
