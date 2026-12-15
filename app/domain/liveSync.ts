/**
 * Atualização ao vivo dos torneios (Supabase Realtime, canal Broadcast).
 *
 * O banco avisa, num canal por torneio, que algo mudou (migração
 * `sincronizacao_ao_vivo`): o torneio foi salvo, alguém se inscreveu ou um
 * jogador lançou um resultado. A parte comum (busca periódica, rajadas) vem de
 * `@countergamehouse/libs/nuvem/liveSync`; aqui ficam o canal e as tabelas do
 * Commander.
 */
import { liveTableIn } from '@countergamehouse/libs/nuvem/liveSync'

export { coalesce, COALESCE_MS, LIVE_EVENT, POLL_FALLBACK_MS, POLL_LIVE_MS, pollDue, pollInterval } from '@countergamehouse/libs/nuvem/liveSync'

/** Tabelas que geram aviso. */
export const LIVE_TABLES = ['tournaments', 'registrations', 'result_reports'] as const
export type LiveTable = typeof LIVE_TABLES[number]

/** Canal de um torneio. */
export function liveTopic(tournamentId: string): string {
  return `torneio:${tournamentId}`
}

/** A tabela citada no aviso, se for uma das conhecidas (o canal é público: o resto é ignorado). */
export function liveTable(payload: unknown): LiveTable | undefined {
  return liveTableIn(payload, LIVE_TABLES)
}
