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
  const byId = new Map(cloud.map(row => [row.id, row]))
  for (const t of local) {
    if (!byId.has(t.id) || isPending(t.id)) byId.set(t.id, eventRowFromLocal(t))
  }
  return [...byId.values()].sort((a, b) => {
    if (a.date !== b.date) {
      if (!a.date) return 1
      if (!b.date) return -1
      return a.date < b.date ? 1 : -1
    }
    return (b.created_at ?? '').localeCompare(a.created_at ?? '')
  })
}

/**
 * Para onde leva o cartão de um torneio em Eventos. Todo mundo, organizador
 * também, abre a página pública (`open`); o organizador tem ainda o botão
 * "Gerenciar" (`manage`). Torneio que ainda não está no site (só neste
 * navegador) não tem página pública: o cartão abre a página de organizador.
 */
export function eventCardLinks(id: string, opts: { onSite: boolean; organizer: boolean }): { open: string; manage?: string } {
  if (!opts.onSite) return { open: `/torneio/${id}` }
  return { open: `/eventos/${id}`, manage: opts.organizer ? `/torneio/${id}` : undefined }
}
