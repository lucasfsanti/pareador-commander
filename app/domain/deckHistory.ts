/**
 * Listas que o jogador já usou, para reaproveitar numa nova inscrição.
 *
 * Cada uso é uma inscrição dele num torneio. A mesma lista usada em vários
 * torneios aparece uma vez só: duas listas são iguais quando têm as mesmas
 * cartas nas mesmas quantidades (comandante e deck principal), mesmo que a
 * coleção, a ordem das linhas ou maiúsculas mudem entre uma exportação e outra.
 * Mudou uma carta, é outra lista.
 *
 * Para o jogador reconhecer a lista: o comandante e o último torneio em que
 * ela foi inscrita (nome e data). O link do deck, se houver, vem junto.
 */
import { cardKey } from './commanders'
import { parseArenaDecklist } from './decklist'

export interface DeckUse {
  tournamentId: string
  tournamentName: string
  /** Data do torneio (AAAA-MM-DD), quando houver. */
  date: string | null
  /** Comandante gravado na inscrição (nome oficial do Scryfall). */
  commander: string | null
  decklist: string | null
  /** Link do deck num site de listas, quando foi cadastrado. */
  deckUrl?: string | null
}

export interface SavedDeck {
  key: string
  /** Texto da lista no uso mais recente (é o que vai para o formulário). */
  decklist: string
  /** Link do deck no uso mais recente que tem link (vai junto para o formulário). */
  deckUrl?: string
  commander?: string
  /** Último torneio em que a lista foi inscrita. */
  lastTournament: { id: string; name: string; date: string | null }
}

/** Identidade da lista: cartas e quantidades do comandante e do deck principal, sem coleção nem ordem. */
export function deckKey(decklist: string): string {
  const deck = parseArenaDecklist(decklist)
  if (!deck.cards.length) return `texto:${decklist.trim().replace(/\s+/g, ' ').toLowerCase()}`
  const counts = new Map<string, number>()
  for (const c of deck.cards) {
    if (c.section !== 'commander' && c.section !== 'deck') continue
    const key = `${c.section === 'commander' ? 'C' : 'D'}:${cardKey(c.name.split(/\s*\/\/\s*/)[0]!)}`
    counts.set(key, (counts.get(key) ?? 0) + c.quantity)
  }
  return [...counts].map(([k, n]) => `${n} ${k}`).sort().join('\n')
}

/** Datas sem valor ficam por último na ordenação. */
const byDate = (a: string | null, b: string | null) => (a ?? '9999').localeCompare(b ?? '9999')

/**
 * Agrupa os usos em listas distintas, da usada mais recentemente para a mais antiga.
 * `exceptTournamentId`: o torneio da inscrição atual não conta como uso anterior.
 */
export function savedDecks(uses: DeckUse[], exceptTournamentId?: string): SavedDeck[] {
  const groups = new Map<string, DeckUse[]>()
  const seen = new Set<string>()
  for (const u of uses) {
    const text = u.decklist?.trim()
    if (!text || u.tournamentId === exceptTournamentId) continue
    // O mesmo torneio pode vir de duas fontes (histórico público e listas privadas).
    const key = deckKey(text)
    if (seen.has(`${u.tournamentId}\n${key}`)) continue
    seen.add(`${u.tournamentId}\n${key}`)
    groups.set(key, [...(groups.get(key) ?? []), { ...u, decklist: text }])
  }

  return [...groups].map(([key, list]) => {
    const sorted = [...list].sort((a, b) => byDate(a.date, b.date))
    const last = [...sorted].reverse().find(u => u.date) ?? sorted.at(-1)!
    const commander = [...sorted].reverse().find(u => u.commander?.trim())?.commander?.trim()
      ?? (parseArenaDecklist(last.decklist!).commanders.join(' + ') || undefined)
    const deckUrl = [...sorted].reverse().find(u => u.deckUrl?.trim())?.deckUrl?.trim()
    return {
      key,
      decklist: last.decklist!,
      ...(deckUrl ? { deckUrl } : {}),
      commander,
      lastTournament: { id: last.tournamentId, name: last.tournamentName, date: last.date },
    }
  }).sort((a, b) => byDate(b.lastTournament.date ?? '', a.lastTournament.date ?? ''))
}

