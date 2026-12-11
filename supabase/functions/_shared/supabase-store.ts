/**
 * Cache das listas importadas e limite de pedidos, no banco do Supabase
 * (supabase/migrations/20261214000000_importacao_de_decks.sql). Só para as
 * Edge Functions: usa a chave service_role, que a função recebe do Supabase
 * (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`). O site não importa este arquivo.
 */
import type { CachedDeck, DeckCache, ImportablePlatform, Throttle } from './importar-deck.ts'

interface Rest {
  (path: string, init?: RequestInit): Promise<Response>
}

function rest(supabaseUrl: string, serviceKey: string, fetchImpl: typeof fetch): Rest {
  return async (path, init = {}) => {
    const res = await fetchImpl(`${supabaseUrl}/rest/v1/${path}`, {
      ...init,
      headers: {
        'apikey': serviceKey,
        'Authorization': `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        ...init.headers,
      },
      signal: AbortSignal.timeout(5_000),
    })
    if (!res.ok) throw new Error(`banco respondeu ${res.status}: ${(await res.text()).slice(0, 200)}`)
    return res
  }
}

/** Linhas com mais que isto são apagadas a cada gravação. */
const CACHE_KEEP_MS = 24 * 60 * 60_000

export function supabaseCache(supabaseUrl: string, serviceKey: string, fetchImpl: typeof fetch = fetch): DeckCache {
  const call = rest(supabaseUrl, serviceKey, fetchImpl)
  return {
    async get(platform: ImportablePlatform, deckId: string): Promise<CachedDeck | null> {
      const query = `platform=eq.${platform}&deck_id=eq.${encodeURIComponent(deckId)}&select=name,decklist,fetched_at`
      const rows = await (await call(`deck_import_cache?${query}`)).json() as { name: string | null; decklist: string; fetched_at: string }[]
      const row = rows[0]
      return row ? { name: row.name, decklist: row.decklist, fetchedAt: row.fetched_at } : null
    },
    async put(platform: ImportablePlatform, deckId: string, deck: CachedDeck): Promise<void> {
      await call('deck_import_cache?on_conflict=platform,deck_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ platform, deck_id: deckId, name: deck.name, decklist: deck.decklist, fetched_at: deck.fetchedAt }),
      })
      const old = new Date(new Date(deck.fetchedAt).getTime() - CACHE_KEEP_MS).toISOString()
      await call(`deck_import_cache?fetched_at=lt.${encodeURIComponent(old)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
    },
  }
}

/**
 * Limite de pedidos guardado no banco, igual para todas as instâncias da
 * função: reserva a próxima vez livre e espera até ela.
 */
export function supabaseThrottle(
  supabaseUrl: string,
  serviceKey: string,
  platform: ImportablePlatform,
  intervalMs: number,
  maxWaitMs: number,
  fetchImpl: typeof fetch = fetch,
): Throttle {
  const call = rest(supabaseUrl, serviceKey, fetchImpl)
  return async () => {
    const res = await call('rpc/reserve_deck_import_slot', {
      method: 'POST',
      body: JSON.stringify({ platform, interval_ms: intervalMs, max_wait_ms: maxWaitMs }),
    })
    const waitMs = Number(await res.json())
    if (!Number.isFinite(waitMs)) throw new Error('resposta inesperada do limite de pedidos')
    if (waitMs < 0) return false
    if (waitMs > 0) await new Promise(resolve => setTimeout(resolve, waitMs))
    return true
  }
}
