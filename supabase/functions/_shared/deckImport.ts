/**
 * Importação de decks por link: reconhece o link e converte o deck do Archidekt
 * para o formato MTG Arena lido por `app/domain/decklist.ts`.
 *
 * Usado pelo site (para reconhecer o link e explicar o que fazer) e pela Edge
 * Function `importar-deck` (que busca o deck, já que o Archidekt não deixa o
 * navegador buscar direto de outro site). Por isso fica aqui, sem dependências:
 * o Deno importa com a extensão `.ts` e o Nuxt pelo alias `~~/supabase/...`.
 *
 * Moxfield e LigaMagic recusam buscas automáticas (o Moxfield pede chave de API
 * para acessos de servidores; a LigaMagic responde com o desafio do Cloudflare),
 * então nesses links o site só mostra como exportar a lista.
 */

export type DeckPlatform = 'archidekt' | 'moxfield' | 'ligamagic'

export interface DeckLink {
  platform: DeckPlatform
  /** Id do deck na plataforma (pode faltar no Moxfield e na LigaMagic, que não são buscados). */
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

/** Plataformas de onde o site busca a lista sozinho. */
export const IMPORTABLE: readonly DeckPlatform[] = ['archidekt']

/** Como exportar a lista no formato MTG Arena em cada plataforma. */
export const EXPORT_STEPS: Record<DeckPlatform, string> = {
  archidekt: 'No Archidekt, abra o deck, clique em Export → MTG Arena e copie o texto.',
  moxfield: 'No Moxfield, abra o deck, clique em Export → MTG Arena e copie o texto.',
  ligamagic: 'Na LigaMagic, abra o deck, clique em Exportar → Magic Arena (MTGA) e copie o texto.',
}

/** Reconhece um link de deck do Archidekt, Moxfield ou LigaMagic (com ou sem https://). */
export function parseDeckLink(input: string): DeckLink | null {
  const text = input.trim()
  if (!text || /\s/.test(text)) return null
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
    const id = path.match(/^\/(?:api\/)?decks\/(\d+)(?:\/|$)/)?.[1]
    return id ? { platform: 'archidekt', id, url: `https://archidekt.com/decks/${id}` } : null
  }
  // Destes dois o site não busca a lista, só explica como exportar: qualquer link do site serve.
  if (host === 'moxfield.com') {
    const id = path.match(/^\/decks\/([\w-]+)/)?.[1] ?? ''
    return { platform: 'moxfield', id, url: url.href }
  }
  if (host === 'ligamagic.com.br') {
    return { platform: 'ligamagic', id: url.searchParams.get('id') ?? '', url: url.href }
  }
  return null
}

export interface ImportResult {
  status: number
  body: { platform?: DeckPlatform; name?: string; decklist?: string; error?: string }
}

/**
 * O que a Edge Function `importar-deck` responde para um link: busca o deck no
 * Archidekt e devolve a lista no formato MTG Arena, ou o erro já em português.
 * `fetchImpl` é o `fetch` (substituído nos testes).
 */
export async function importDeckFromLink(input: unknown, fetchImpl: typeof fetch): Promise<ImportResult> {
  const link = typeof input === 'string' ? parseDeckLink(input) : null
  if (!link) return { status: 400, body: { error: 'Link não reconhecido. Use o link de um deck do Archidekt, Moxfield ou LigaMagic.' } }
  if (!IMPORTABLE.includes(link.platform)) {
    return { status: 422, body: { platform: link.platform, error: `${PLATFORM_SUBJECT[link.platform]} não deixa outros sites buscarem a lista. ${EXPORT_STEPS[link.platform]}` } }
  }

  let res: Response
  try {
    res = await fetchImpl(`https://archidekt.com/api/decks/${link.id}/`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    })
  }
  catch {
    return { status: 502, body: { platform: link.platform, error: 'Não foi possível falar com o Archidekt. Tente de novo ou cole a lista exportada.' } }
  }
  if (res.status === 404 || res.status === 403 || res.status === 401) {
    return { status: 404, body: { platform: link.platform, error: 'Deck não encontrado no Archidekt. Confira o link e se o deck não está privado.' } }
  }
  if (!res.ok) {
    return { status: 502, body: { platform: link.platform, error: `O Archidekt respondeu com erro (${res.status}). Tente de novo ou cole a lista exportada.` } }
  }

  let deck: ArchidektDeck
  try {
    deck = await res.json() as ArchidektDeck
    if (!Array.isArray(deck?.cards)) throw new Error('sem cartas')
  }
  catch {
    return { status: 502, body: { platform: link.platform, error: 'Resposta inesperada do Archidekt. Cole a lista exportada.' } }
  }
  return { status: 200, body: { platform: link.platform, ...archidektToArena(deck) } }
}

/** Partes da resposta de `https://archidekt.com/api/decks/:id/` usadas na conversão. */
export interface ArchidektDeck {
  name?: string
  categories?: { name: string; isPremier?: boolean; includedInDeck?: boolean }[]
  cards: {
    quantity: number
    categories?: string[] | null
    companion?: boolean
    deletedAt?: string | null
    card: {
      collectorNumber?: string | null
      edition?: { editioncode?: string | null } | null
      oracleCard: { name: string }
    }
  }[]
}

/** Converte o deck do Archidekt para o texto no formato MTG Arena. */
export function archidektToArena(deck: ArchidektDeck): { name: string; decklist: string } {
  const categories = new Map((deck.categories ?? []).map(c => [c.name, c]))
  const commander: string[] = []
  const companion: string[] = []
  const main: string[] = []

  for (const entry of deck.cards) {
    if (entry.deletedAt || entry.quantity <= 0) continue
    const cats = entry.categories ?? []
    const set = entry.card.edition?.editioncode?.toUpperCase() ?? ''
    const number = entry.card.collectorNumber?.trim() ?? ''
    // O leitor da lista só reconhece a edição com 2 a 8 letras/números e o número sem espaços.
    const printing = /^[A-Z0-9_]{2,8}$/.test(set) && number && !/\s/.test(number) ? ` (${set}) ${number}` : ''
    const line = `${entry.quantity} ${entry.card.oracleCard.name}${printing}`

    if (entry.companion) companion.push(line)
    else if (cats.some(c => categories.get(c)?.isPremier)) commander.push(line)
    // A primeira categoria decide se a carta está no deck (Maybeboard e Sideboard ficam de fora).
    else if (!cats.length || categories.get(cats[0]!)?.includedInDeck !== false) main.push(line)
  }

  const name = deck.name?.trim() ?? ''
  const sections: string[] = []
  if (name) sections.push(`About\nName ${name}`)
  if (commander.length) sections.push(`Commander\n${commander.join('\n')}`)
  if (companion.length) sections.push(`Companion\n${companion.join('\n')}`)
  if (main.length) sections.push(`Deck\n${main.join('\n')}`)
  return { name, decklist: sections.join('\n\n') }
}
