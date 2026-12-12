/**
 * Conferência dos nomes das cartas de uma lista no Scryfall, em inglês ou em
 * português. Aqui fica só a parte pura (quais nomes conferir, como montar os
 * pedidos e como ler as respostas); os pedidos ficam em
 * `composables/useCardNames.ts`.
 *
 * 1. Os nomes em inglês vão em lote para `POST /cards/collection` (até 75 por
 *    pedido). Cartas de duas faces e divididas vão só com a face da frente,
 *    porque o Scryfall não acha "Frente // Verso" nesse endpoint.
 * 2. O que ele não achar é procurado em português, também em lote, com a
 *    busca `lang:pt (!"Nome 1" or !"Nome 2" …)`, que compara com o nome
 *    impresso da carta em português.
 * 3. O que não aparecer em nenhum dos dois é carta não encontrada (erro).
 *
 * Sem internet, a conferência não acontece: a lista fica com um aviso e pode
 * ser inscrita. O banco não confere nomes (só o formato e o tamanho, em
 * `decklist_error`).
 */
import { cardKey } from './commanders'
import { frontFace, type ParsedDeck } from './decklist'

/** Chave para comparar nomes: sem maiúsculas, acentos, espaços repetidos nem apóstrofo curvo. */
export function nameKey(name: string): string {
  return cardKey(name.replace(/[’‘`´]/g, '\''))
}

/**
 * Nomes a conferir: as cartas que contam (comandante, companion e deck), com a
 * face da frente, sem repetir. Maybeboard, sideboard e tokens ficam de fora.
 */
export function deckCardNames(deck: ParsedDeck): string[] {
  const names = new Map<string, string>()
  for (const card of deck.cards) {
    if (card.section === 'sideboard') continue
    const name = frontFace(card.name).replace(/"/g, '').trim()
    if (name && !names.has(nameKey(name))) names.set(nameKey(name), name)
  }
  return [...names.values()]
}

/** Divide em lotes de até `size`. */
export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/** Tamanho máximo de um lote do `/cards/collection`. */
export const COLLECTION_BATCH = 75

/** Corpo do `POST /cards/collection` para os nomes. */
export function collectionBody(names: string[]): { identifiers: { name: string }[] } {
  return { identifiers: names.map(name => ({ name })) }
}

/** Nomes que o `/cards/collection` não achou (o campo `not_found` devolve os identificadores enviados). */
export function collectionNotFound(names: string[], response: { not_found?: { name?: string }[] }): string[] {
  const missing = new Set((response.not_found ?? []).map(id => nameKey(id.name ?? '')))
  return names.filter(name => missing.has(nameKey(name)))
}

/** Limite de caracteres de cada busca em português (a URL do Scryfall não pode ser longa demais). */
export const PT_QUERY_MAX = 900

/** Buscas `lang:pt (!"A" or !"B" …)` que cobrem todos os nomes, cada uma com até `PT_QUERY_MAX` caracteres. */
export function portugueseQueries(names: string[], max = PT_QUERY_MAX): { query: string; names: string[] }[] {
  const out: { query: string; names: string[] }[] = []
  let batch: string[] = []
  const build = (list: string[]) => `lang:pt (${list.map(n => `!"${n}"`).join(' or ')})`
  for (const name of names) {
    if (batch.length && build([...batch, name]).length > max) {
      out.push({ query: build(batch), names: batch })
      batch = []
    }
    batch.push(name)
  }
  if (batch.length) out.push({ query: build(batch), names: batch })
  return out
}

/** Carta em português como vem da busca do Scryfall. */
export interface PrintedCard {
  name: string
  printed_name?: string
  card_faces?: { name?: string; printed_name?: string }[]
}

/** Nomes que a busca em português não achou, comparando com os nomes impressos (e das faces). */
export function portugueseNotFound(names: string[], cards: PrintedCard[]): string[] {
  const found = new Set<string>()
  for (const card of cards) {
    for (const name of [card.printed_name, ...(card.card_faces ?? []).map(f => f.printed_name)]) {
      if (name) {
        found.add(nameKey(name))
        found.add(nameKey(frontFace(name)))
      }
    }
  }
  return names.filter(name => !found.has(nameKey(name)))
}

/** Resultado da conferência dos nomes de uma lista. */
export type NameCheck =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'done'; unknown: string[] }
  | { status: 'failed' }

/**
 * A lista com o resultado da conferência dos nomes: cada carta não encontrada
 * vira um erro com o número da linha dela; conferência em andamento ou sem
 * internet viram aviso.
 */
export function withNameCheck(deck: ParsedDeck, check: NameCheck): ParsedDeck {
  if (check.status === 'checking') {
    return { ...deck, warnings: [...deck.warnings, 'Conferindo os nomes das cartas no Scryfall…'] }
  }
  if (check.status === 'failed') {
    return { ...deck, warnings: [...deck.warnings, 'Não foi possível conferir os nomes das cartas no Scryfall (sem internet?).'] }
  }
  if (check.status === 'done' && check.unknown.length) {
    const unknown = new Set(check.unknown.map(nameKey))
    const missing = deck.cards
      .filter(c => c.section !== 'sideboard' && unknown.has(nameKey(frontFace(c.name).replace(/"/g, ''))))
      .sort((a, b) => (a.line ?? 0) - (b.line ?? 0))
    return {
      ...deck,
      errors: [...deck.errors, ...missing.map(c => `${c.line ? `Linha ${c.line}: ` : ''}“${c.name}” não encontrada no Scryfall, em português ou inglês. Confira o nome.`)],
      lineIssues: [...deck.lineIssues, ...missing.filter(c => c.line).map(c => ({ line: c.line!, note: 'carta não encontrada' }))],
    }
  }
  return deck
}
