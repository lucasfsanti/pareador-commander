import { eventCardLinks, mergeEventRows as mergeRows } from '@countergamehouse/libs/evento/eventList'
import type { Tournament, TournamentStatus } from './types'

/** Um torneio na lista de Eventos: como vem do histórico online, ou montado a partir da cópia deste navegador. */
export interface EventRow {
  id: string
  name: string
  date: string | null
  status: TournamentStatus
  player_count: number
  /** Tags do torneio (`settings.tags` do documento público). */
  tags: string[] | null
  created_at: string | null
  /** Campeão (só ele: a consulta filtra `champion = true`). */
  tournament_entries: { name: string; commander: string | null }[]
}

/** Linha da lista a partir do torneio guardado neste navegador (os mesmos campos que `toCloudPayload` envia). */
export function eventRowFromLocal(t: Tournament): EventRow {
  const champion = t.players.find(p => p.id === t.championId)
  return {
    id: t.id,
    name: t.settings.name,
    date: t.settings.date || null,
    status: t.status,
    player_count: t.players.length,
    tags: t.settings.tags ?? null,
    created_at: t.createdAt,
    tournament_entries: champion ? [{ name: champion.name, commander: champion.commander ?? null }] : [],
  }
}

/**
 * Junta a lista do histórico online com os torneios deste navegador: os que
 * ainda não foram enviados entram na lista, e os que têm mudanças a enviar
 * aparecem como estão aqui (mais novos que os do site). Ordem do site: data
 * mais recente primeiro (sem data no fim), depois o criado por último.
 */
export function mergeEventRows(cloud: EventRow[], local: Tournament[], isPending: (id: string) => boolean): EventRow[] {
  return mergeRows(cloud, local, { id: t => t.id, toRow: eventRowFromLocal, isPending })
}

/** Para onde leva o cartão de um torneio em Eventos (`@countergamehouse/libs/evento/eventList`). */
export { eventCardLinks }
