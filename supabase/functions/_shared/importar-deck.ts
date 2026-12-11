/**
 * Importação de listas pelo link do deck: a parte genérica, igual para todas
 * as plataformas.
 *
 * - Reconhece o link (Archidekt, Moxfield, LigaMagic) e diz como exportar a
 *   lista em cada site. O site usa isso no campo "Link do deck".
 * - `importDeck` / `handleImportRequest`: o que cada Edge Function faz com um
 *   pedido. Aceita só links da própria plataforma, devolve do cache quando
 *   pode, respeita o limite de pedidos da plataforma, busca, converte e
 *   guarda no cache.
 *
 * Cada plataforma é uma Edge Function (`importar-archidekt`,
 * `importar-moxfield`) com a sua `DeckSource` (`archidekt.ts`, `moxfield.ts`).
 * Os sites não deixam o navegador buscar o deck de outro site (CORS), e o
 * Moxfield só aceita pedidos de servidores com o user-agent que ele fornece,
 * que só a função `importar-moxfield` conhece.
 *
 * Sem dependências: o Deno importa com a extensão `.ts` e o Nuxt pelo alias
 * `~~/supabase/...`. O que fala com o banco fica em `supabase-store.ts`, que o
 * site não importa.
 */

export type DeckPlatform = 'archidekt' | 'moxfield' | 'ligamagic'
/** Plataformas de onde a lista pode ser importada pelo link. */
export type ImportablePlatform = 'archidekt' | 'moxfield'

export interface DeckLink {
  platform: DeckPlatform
  /** Id do deck na plataforma ('' quando o link não traz um). */
  id: string
  /** Link normalizado (com https://). */
  url: string
}

export const PLATFORM_NAMES: Record<DeckPlatform, string> = {
  archidekt: 'Archidekt',
  moxfield: 'Moxfield',
  ligamagic: 'LigaMagic',
}

/** O nome com artigo, para começar frases ("A LigaMagic não deixa…"). */
export const PLATFORM_SUBJECT: Record<DeckPlatform, string> = {
  archidekt: 'O Archidekt',
  moxfield: 'O Moxfield',
  ligamagic: 'A LigaMagic',
}

/** Edge Function que importa de cada plataforma. */
export const IMPORT_FUNCTIONS: Record<ImportablePlatform, string> = {
  archidekt: 'importar-archidekt',
  moxfield: 'importar-moxfield',
}

/** Como exportar a lista no formato MTG Arena em cada plataforma. */
export const EXPORT_STEPS: Record<DeckPlatform, string> = {
  archidekt: 'No Archidekt, abra o deck, clique em Export → MTG Arena e copie o texto.',
  moxfield: 'No Moxfield, abra o deck, clique em Export → MTG Arena e copie o texto.',
  ligamagic: 'Na LigaMagic, abra o deck, clique em Exportar → Magic Arena (MTGA) e copie o texto.',
}

/** Por quanto tempo a lista guardada no cache é devolvida sem buscar o deck de novo. */
export const CACHE_MAX_AGE_MS = 5 * 60_000

/** Reconhece um link de deck do Archidekt, Moxfield ou LigaMagic (com ou sem https://). */
export function parseDeckLink(input: string): DeckLink | null {
  const text = input.trim()
  if (!text || /\s/.test(text) || text.length > 500) return null
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  }
  catch {
    return null
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  const path = url.pathname

  if (host === 'archidekt.com') {
    const id = path.match(/^\/(?:api\/)?decks\/(\d{1,12})(?:\/|$)/)?.[1]
    return id ? { platform: 'archidekt', id, url: `https://archidekt.com/decks/${id}` } : null
  }
  if (host === 'moxfield.com') {
    const id = path.match(/^\/decks\/([\w-]{1,64})(?:\/|$)/)?.[1]
    return id ? { platform: 'moxfield', id, url: `https://moxfield.com/decks/${id}` } : { platform: 'moxfield', id: '', url: url.href }
  }
  // Da LigaMagic a lista não é importada, só se explica como exportar: qualquer link do site serve.
  if (host === 'ligamagic.com.br') {
    return { platform: 'ligamagic', id: url.searchParams.get('id') ?? '', url: url.href }
  }
  return null
}

/** O link é de um deck cuja lista pode ser importada (plataforma com importação e id do deck). */
export function importableLink(link: DeckLink | null): link is DeckLink & { platform: ImportablePlatform } {
  return !!link?.id && link.platform in IMPORT_FUNCTIONS
}

// ---------- formato MTG Arena ----------

/** Uma linha da lista: "1 Sol Ring (C21) 263", sem a edição quando o leitor não a reconheceria. */
export function arenaLine(quantity: number, name: string, set?: string | null, number?: string | null): string {
  const code = set?.trim().toUpperCase() ?? ''
  const cn = number?.trim() ?? ''
  // O leitor da lista (app/domain/decklist.ts) só reconhece a edição com 2 a 8 letras/números e o número sem espaços.
  const printing = /^[A-Z0-9_]{2,8}$/.test(code) && cn && !/\s/.test(cn) ? ` (${code}) ${cn}` : ''
  return `${quantity} ${name.trim()}${printing}`
}

export interface ArenaDeck {
  name: string
  commander: string[]
  companion: string[]
  main: string[]
}

/** Junta as seções no texto do formato MTG Arena (About, Commander, Companion, Deck). */
export function arenaText(deck: ArenaDeck): string {
  const sections: string[] = []
  if (deck.name) sections.push(`About\nName ${deck.name}`)
  if (deck.commander.length) sections.push(`Commander\n${deck.commander.join('\n')}`)
  if (deck.companion.length) sections.push(`Companion\n${deck.companion.join('\n')}`)
  if (deck.main.length) sections.push(`Deck\n${deck.main.join('\n')}`)
  return sections.join('\n\n')
}

// ---------- a função no servidor ----------

/** O que uma plataforma responde: a lista convertida ou o erro já em português. */
export type SourceResult =
  | { ok: true; name: string; decklist: string }
  | { ok: false; status: number; error: string }

/** Uma plataforma de onde a Edge Function importa. */
export interface DeckSource {
  platform: ImportablePlatform
  /** Pode buscar agora (o Moxfield sem o user-agent configurado não pode). */
  available: boolean
  /** Busca o deck pelo id e converte para o formato MTG Arena. `fetchImpl` é o `fetch` (substituído nos testes). */
  fetchDeck(id: string, fetchImpl: typeof fetch): Promise<SourceResult>
}

export interface CachedDeck {
  name: string | null
  decklist: string
  fetchedAt: string
}

/** Cache das listas importadas (no banco, em `supabase-store.ts`; em memória nos testes). */
export interface DeckCache {
  get(platform: ImportablePlatform, deckId: string): Promise<CachedDeck | null>
  put(platform: ImportablePlatform, deckId: string, deck: CachedDeck): Promise<void>
}

/**
 * Limite de pedidos da plataforma: espera a vez de buscar. Devolve false se há
 * gente demais na fila (a busca não deve ser feita). Lança erro se não deu para
 * reservar a vez: aí também não se busca, para nunca passar do limite.
 */
export type Throttle = () => Promise<boolean>

export interface ImportDeps {
  fetch: typeof fetch
  cache?: DeckCache
  throttle?: Throttle
  /** Relógio (substituído nos testes). */
  now?: () => Date
  /** Onde registrar falhas do cache e da plataforma (nunca com segredos). */
  log?: (message: string) => void
}

export interface ImportRequest {
  url?: unknown
  /** Ignora o cache e busca o deck de novo ("Buscar de novo"). */
  refresh?: unknown
}

export interface ImportBody {
  platform?: DeckPlatform
  name?: string
  decklist?: string
  /** Quando a lista foi buscada na plataforma (ISO). */
  fetchedAt?: string
  /** A lista veio do cache (foi buscada há pouco por outro pedido). */
  cached?: boolean
  error?: string
}

export interface ImportResult {
  status: number
  body: ImportBody
}

/** Importa o deck do link pela plataforma da função. Nunca lança: erros viram a resposta, em português. */
export async function importDeck(request: ImportRequest, source: DeckSource, deps: ImportDeps): Promise<ImportResult> {
  const { platform } = source
  const site = PLATFORM_NAMES[platform]
  const link = typeof request.url === 'string' ? parseDeckLink(request.url) : null
  if (!link || link.platform !== platform || !link.id) {
    const example = platform === 'archidekt' ? 'archidekt.com/decks/…' : 'moxfield.com/decks/…'
    return { status: 400, body: { error: `Link não reconhecido. Use o link de um deck do ${site} (${example}).` } }
  }
  if (!source.available) {
    return { status: 503, body: { platform, error: `A importação do ${site} ainda não está ativa. ${EXPORT_STEPS[platform]}` } }
  }

  const now = deps.now ?? (() => new Date())
  const log = deps.log ?? (() => {})

  if (deps.cache && request.refresh !== true) {
    try {
      const hit = await deps.cache.get(platform, link.id)
      if (hit && now().getTime() - new Date(hit.fetchedAt).getTime() < CACHE_MAX_AGE_MS) {
        return { status: 200, body: { platform, name: hit.name ?? '', decklist: hit.decklist, fetchedAt: hit.fetchedAt, cached: true } }
      }
    }
    catch (e) {
      log(`cache (leitura): ${(e as Error).message}`)
    }
  }

  if (deps.throttle) {
    let turn: boolean
    try {
      turn = await deps.throttle()
    }
    catch (e) {
      log(`limite de pedidos: ${(e as Error).message}`)
      return { status: 503, body: { platform, error: `Não foi possível buscar no ${site} agora. Tente de novo ou cole a lista exportada.` } }
    }
    if (!turn) {
      return { status: 429, body: { platform, error: `Muitas importações do ${site} ao mesmo tempo. Tente de novo em alguns segundos ou cole a lista exportada.` } }
    }
  }

  let result: SourceResult
  try {
    result = await source.fetchDeck(link.id, deps.fetch)
  }
  catch (e) {
    log(`${platform}: ${(e as Error).message}`)
    result = { ok: false, status: 502, error: `Não foi possível falar com o ${site}. Tente de novo ou cole a lista exportada.` }
  }
  if (!result.ok) return { status: result.status, body: { platform, error: result.error } }

  const fetchedAt = now().toISOString()
  if (deps.cache) {
    try {
      await deps.cache.put(platform, link.id, { name: result.name || null, decklist: result.decklist, fetchedAt })
    }
    catch (e) {
      log(`cache (gravação): ${(e as Error).message}`)
    }
  }
  return { status: 200, body: { platform, name: result.name, decklist: result.decklist, fetchedAt, cached: false } }
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

/** A Edge Function inteira: recebe `{ url, refresh? }` por POST e responde em JSON. */
export async function handleImportRequest(req: Request, source: DeckSource, deps: ImportDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const json = (status: number, body: ImportBody) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' })

  let request: ImportRequest = {}
  try {
    const parsed = await req.json()
    if (parsed && typeof parsed === 'object') request = parsed as ImportRequest
  }
  catch {
    // Corpo inválido: responde como link não reconhecido.
  }
  const { status, body } = await importDeck(request, source, deps)
  return json(status, body)
}
