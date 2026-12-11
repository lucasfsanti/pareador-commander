/**
 * Archidekt: busca o deck pela API pública (`archidekt.com/api/decks/:id/`) e
 * converte para o formato MTG Arena. Usado pela Edge Function
 * `importar-archidekt` (o Archidekt não deixa o navegador buscar de outro site).
 */
import { arenaLine, arenaText, type DeckSource, type SourceResult } from './importar-deck.ts'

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
    const line = arenaLine(entry.quantity, entry.card.oracleCard.name, entry.card.edition?.editioncode, entry.card.collectorNumber)

    if (entry.companion) companion.push(line)
    else if (cats.some(c => categories.get(c)?.isPremier)) commander.push(line)
    // A primeira categoria decide se a carta está no deck (Maybeboard e Sideboard ficam de fora).
    else if (!cats.length || categories.get(cats[0]!)?.includedInDeck !== false) main.push(line)
  }

  const name = deck.name?.trim() ?? ''
  return { name, decklist: arenaText({ name, commander, companion, main }) }
}

async function fetchArchidekt(id: string, fetchImpl: typeof fetch): Promise<SourceResult> {
  const res = await fetchImpl(`https://archidekt.com/api/decks/${id}/`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  })
  if (res.status === 404 || res.status === 403 || res.status === 401) {
    return { ok: false, status: 404, error: 'Deck não encontrado no Archidekt. Confira o link e se o deck não está privado.' }
  }
  if (!res.ok) {
    return { ok: false, status: 502, error: `O Archidekt respondeu com erro (${res.status}). Tente de novo ou cole a lista exportada.` }
  }
  let deck: ArchidektDeck
  try {
    deck = await res.json() as ArchidektDeck
    if (!Array.isArray(deck?.cards)) throw new Error('sem cartas')
  }
  catch {
    return { ok: false, status: 502, error: 'Resposta inesperada do Archidekt. Cole a lista exportada.' }
  }
  return { ok: true, ...archidektToArena(deck) }
}

export const archidektSource: DeckSource = {
  platform: 'archidekt',
  available: true,
  fetchDeck: fetchArchidekt,
}
