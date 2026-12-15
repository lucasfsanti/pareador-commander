/**
 * Avisos ao vivo de mudanças num torneio (ver `domain/liveSync.ts`). O canal
 * e a divisão entre quem ouve vêm do `listenLive` de @countergamehouse/libs.
 */
import { LIVE_TABLES, liveTopic, type LiveTable } from '~/domain/liveSync'

/**
 * Ouve os avisos de um torneio. Retorna a função que para de ouvir. Sem o
 * Supabase configurado, não faz nada (a busca periódica segue sozinha).
 */
export function listenTournament(id: string, listener: (table: LiveTable) => void): () => void {
  return listenLive(liveTopic(id), LIVE_TABLES, listener)
}

/** O canal do torneio está ligado (os avisos estão chegando). */
export function isLive(id: string): boolean {
  return isLiveTopic(liveTopic(id))
}
