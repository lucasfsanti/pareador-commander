/**
 * Moxfield: busca o deck pela API interna (`api2.moxfield.com/v3/decks/all/:id`)
 * e converte para o formato MTG Arena. Usado pela Edge Function
 * `importar-moxfield`.
 *
 * O Moxfield só aceita pedidos de servidores com o user-agent que ele fornece
 * (segredo `MOXFIELD_USER_AGENT` da função, nunca no código nem nos logs), e
 * com no máximo 1 pedido por segundo: a função espera a vez pelo limite
 * guardado no banco (`reserve_deck_import_slot`). A API não é documentada nem
 * tem suporte: se a resposta mudar, a conversão abaixo é o lugar a ajustar.
 */
import { arenaLine, arenaText, type DeckSource, type SourceResult } from './importar-deck.ts'

/** Intervalo entre pedidos ao Moxfield (o limite é 1 por segundo; a folga cobre a variação da rede). */
export const MOXFIELD_INTERVAL_MS = 1500
/** Espera máxima na fila: acima disso a função pede para tentar de novo em alguns segundos. */
export const MOXFIELD_MAX_WAIT_MS = 10_000

interface MoxfieldBoard {
  count?: number
  cards?: Record<string, {
    quantity: number
    card: { name: string; set?: string | null; cn?: string | null }
  }>
}

/** Partes da resposta de `https://api2.moxfield.com/v3/decks/all/:id` usadas na conversão. */
export interface MoxfieldDeck {
  name?: string
  boards: {
    commanders?: MoxfieldBoard
    companions?: MoxfieldBoard
    mainboard?: MoxfieldBoard
    [board: string]: MoxfieldBoard | undefined
  }
}

function boardLines(board: MoxfieldBoard | undefined): string[] {
  return Object.values(board?.cards ?? {})
    .filter(entry => entry.quantity > 0 && entry.card?.name)
    .map(entry => arenaLine(entry.quantity, entry.card.name, entry.card.set, entry.card.cn))
    .sort((a, b) => a.replace(/^\d+ /, '').localeCompare(b.replace(/^\d+ /, '')))
}

/**
 * Converte o deck do Moxfield para o texto no formato MTG Arena: comandantes,
 * companion e o deck principal (em ordem alfabética). Sideboard, maybeboard,
 * tokens e os demais quadros ficam de fora.
 */
export function moxfieldToArena(deck: MoxfieldDeck): { name: string; decklist: string } {
  const name = deck.name?.trim() ?? ''
  return {
    name,
    decklist: arenaText({
      name,
      commander: boardLines(deck.boards.commanders),
      companion: boardLines(deck.boards.companions),
      main: boardLines(deck.boards.mainboard),
    }),
  }
}

/** A plataforma Moxfield para a Edge Function, com o user-agent fornecido pelo Moxfield (vazio: importação desligada). */
export function moxfieldSource(userAgent: string | undefined): DeckSource {
  const agent = userAgent?.trim() ?? ''
  return {
    platform: 'moxfield',
    available: !!agent,
    async fetchDeck(id: string, fetchImpl: typeof fetch): Promise<SourceResult> {
      const res = await fetchImpl(`https://api2.moxfield.com/v3/decks/all/${encodeURIComponent(id)}`, {
        headers: { 'User-Agent': agent, 'Accept': 'application/json' },
        signal: AbortSignal.timeout(10_000),
      })
      if (res.status === 404) {
        return { ok: false, status: 404, error: 'Deck não encontrado no Moxfield. Confira o link e se o deck não está privado.' }
      }
      if (res.status === 429) {
        return { ok: false, status: 429, error: 'O Moxfield pediu para esperar. Tente de novo em alguns segundos ou cole a lista exportada.' }
      }
      if (!res.ok) {
        return { ok: false, status: 502, error: `O Moxfield respondeu com erro (${res.status}). Tente de novo ou cole a lista exportada.` }
      }
      let deck: MoxfieldDeck
      try {
        deck = await res.json() as MoxfieldDeck
        if (!deck?.boards || typeof deck.boards !== 'object') throw new Error('sem quadros')
      }
      catch {
        return { ok: false, status: 502, error: 'Resposta inesperada do Moxfield. Cole a lista exportada.' }
      }
      return { ok: true, ...moxfieldToArena(deck) }
    },
  }
}
