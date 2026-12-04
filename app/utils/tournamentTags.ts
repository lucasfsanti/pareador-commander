import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Tipo (tags) de cada torneio do histórico, por id. As tags ficam no documento
 * público do torneio (`data.settings.tags`); a consulta traz só esse pedaço.
 */
export async function fetchTournamentTags(sb: SupabaseClient): Promise<Map<string, string[]>> {
  const rows = await fetchAllPages<{ id: string; tags: unknown }>((from, to) => sb.from('tournaments')
    .select('id, tags:data->settings->tags', { count: 'exact' })
    .order('id')
    .range(from, to) as unknown as PromiseLike<{ data: { id: string; tags: unknown }[] | null; error: { message: string } | null; count: number | null }>)
  return new Map(rows.map(r => [r.id, Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string') : []]))
}
