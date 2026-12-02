/**
 * Estatísticas da página de um comandante (sem Vue, para testar). O
 * retrospecto contra cada adversário vem pronto do banco
 * (`commander_matchups`, em supabase/migrations); aqui ficam os números do
 * topo, o desempenho de cada jogador e as cartas das listas.
 */
import { cardKey } from './commanders'
import { parseArenaDecklist } from './decklist'

/** Um assento do comandante numa mesa. */
export interface SeatRow {
  tournament_id: string
  round_number: number
  table_number: number
  entry_id: string
  outcome: 'win' | 'draw' | 'loss' | 'bye' | null
}

/** Uma linha do retrospecto (`commander_matchups`). */
export interface Matchup {
  opponent: string
  /** Mesas em que os dois comandantes jogaram juntos. */
  matches: number
  /** Mesas vencidas pelo comandante da página. */
  wins: number
  /** Mesas vencidas pelo adversário. */
  opponent_wins: number
  draws: number
}

export interface CommanderSummary {
  entries: number
  players: number
  titles: number
  topCuts: number
  /** Mesas jogadas e vencidas (assentos com resultado, sem byes). */
  matches: number
  wins: number
}

/** Números do topo da página, a partir das inscrições e dos assentos do comandante já filtrados. */
export function commanderSummary(
  entries: { player_id: string; champion: boolean; top_cut_seed: number | null }[],
  seats: SeatRow[],
): CommanderSummary {
  const played = seats.filter(s => s.outcome === 'win' || s.outcome === 'draw' || s.outcome === 'loss')
  return {
    entries: entries.length,
    players: new Set(entries.map(e => e.player_id)).size,
    titles: entries.filter(e => e.champion).length,
    topCuts: entries.filter(e => e.top_cut_seed !== null).length,
    matches: played.length,
    wins: played.filter(s => s.outcome === 'win').length,
  }
}

export interface PlayerRecord {
  player_id: string
  name: string
  /** Torneios em que o jogador usou o comandante. */
  tournaments: number
  titles: number
  matches: number
  wins: number
  draws: number
  losses: number
}

/**
 * Jogadores que usaram o comandante: quantos torneios, títulos e o V-E-D das
 * mesas jogadas com ele (sem byes). Mostra o nome da inscrição mais recente.
 * Ordem: quem mais jogou torneios com o comandante; empate → maior taxa de
 * vitória, depois mais mesas e o nome.
 */
export function playerRecords(
  entries: { tournament_id: string; id: string; player_id: string; name: string; champion: boolean; tournaments: { date: string | null } }[],
  seats: SeatRow[],
): PlayerRecord[] {
  const byEntry = new Map(entries.map(e => [`${e.tournament_id}|${e.id}`, e.player_id]))
  const rows = new Map<string, PlayerRecord & { lastDate: string }>()
  for (const e of entries) {
    const date = e.tournaments.date ?? ''
    const row = rows.get(e.player_id) ?? { player_id: e.player_id, name: e.name, lastDate: date, tournaments: 0, titles: 0, matches: 0, wins: 0, draws: 0, losses: 0 }
    row.tournaments++
    if (e.champion) row.titles++
    if (date > row.lastDate) Object.assign(row, { name: e.name, lastDate: date })
    rows.set(e.player_id, row)
  }
  for (const s of seats) {
    const row = rows.get(byEntry.get(`${s.tournament_id}|${s.entry_id}`) ?? '')
    if (!row) continue
    if (s.outcome === 'win') row.wins++
    else if (s.outcome === 'draw') row.draws++
    else if (s.outcome === 'loss') row.losses++
    else continue
    row.matches++
  }
  const rate = (r: PlayerRecord) => (r.matches ? r.wins / r.matches : -1)
  return [...rows.values()]
    .map(({ lastDate: _, ...r }) => r)
    .sort((a, b) => b.tournaments - a.tournaments || rate(b) - rate(a) || b.matches - a.matches || a.name.localeCompare(b.name))
}

/**
 * Ordem das listas: torneio mais recente primeiro; no mesmo torneio, o melhor
 * resultado (campeão, depois quem jogou o top cut, depois a classificação).
 */
export function compareByTournamentAndResult(
  a: { tournament_id: string; rank: number | null; top_cut_seed: number | null; champion: boolean; tournaments: { date: string | null } },
  b: { tournament_id: string; rank: number | null; top_cut_seed: number | null; champion: boolean; tournaments: { date: string | null } },
): number {
  return (b.tournaments.date ?? '').localeCompare(a.tournaments.date ?? '')
    || a.tournament_id.localeCompare(b.tournament_id)
    || Number(b.champion) - Number(a.champion)
    || Number(b.top_cut_seed !== null) - Number(a.top_cut_seed !== null)
    || (a.rank ?? Infinity) - (b.rank ?? Infinity)
}

export interface CardCount {
  name: string
  /** Em quantas listas a carta aparece (no deck principal). */
  decks: number
}

/** Terrenos básicos (snow-covered conta como o básico comum) → tipo, na ordem WUBRG e Wastes. */
const BASIC_TYPES = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes'] as const
const BASIC_LANDS = new Map<string, string>(BASIC_TYPES.flatMap(t => [[t.toLowerCase(), t], [`snow-covered ${t.toLowerCase()}`, t]]))

export interface BasicLandCount {
  /** Quantidade de terrenos básicos (do grupo) no deck. */
  basics: number
  /** Quantas listas usam essa quantidade. */
  decks: number
}

export interface BasicLandGroup {
  /** Tipo: Plains, Island, Swamp, Mountain, Forest ou Wastes. */
  type: string
  /** Para cada quantidade, em quantas listas ela aparece (listas sem o tipo contam com 0). */
  counts: BasicLandCount[]
  /** A quantidade mais usada entre as listas que têm o tipo (no empate, a menor). */
  mostCommon: BasicLandCount
  /** Média de básicos do grupo por lista. */
  average: number
}

export interface ListStats {
  /** Listas com deck principal (as que entram nas contas). */
  total: number
  /**
   * Em quantas listas cada carta do deck principal aparece (sem o comandante,
   * o sideboard e os terrenos básicos). Cartas dupla-face contam pela frente.
   */
  cards: CardCount[]
  /**
   * Terrenos básicos de cada tipo que aparece em alguma lista
   * (ex.: 30% usam 18 Island, 40% usam 20 Island).
   */
  basics: BasicLandGroup[]
}

/** Cartas e terrenos básicos das listas, lendo cada lista uma vez só. */
export function listStats(decklists: string[]): ListStats {
  const cards = new Map<string, CardCount>()
  const perDeck: Map<string, number>[] = []
  let total = 0
  for (const text of decklists) {
    const main = parseArenaDecklist(text).cards.filter(c => c.section === 'deck')
    if (!main.length) continue
    total++
    const names = new Map<string, string>()
    const basics = new Map<string, number>()
    for (const c of main) {
      const name = c.name.split(/\s*\/\/\s*/)[0]!.trim()
      const key = cardKey(name)
      const type = BASIC_LANDS.get(key)
      if (!type) {
        names.set(key, name)
        continue
      }
      basics.set(type, (basics.get(type) ?? 0) + c.quantity)
    }
    perDeck.push(basics)
    for (const [key, name] of names) {
      const row = cards.get(key)
      if (row) row.decks++
      else cards.set(key, { name, decks: 1 })
    }
  }
  return {
    total,
    cards: [...cards.values()].sort((x, y) => y.decks - x.decks || x.name.localeCompare(y.name)),
    basics: BASIC_TYPES
      .filter(type => perDeck.some(d => d.has(type)))
      .map(type => basicGroup(type, perDeck.map(d => d.get(type) ?? 0))),
  }
}

function basicGroup(type: string, amounts: number[]): BasicLandGroup {
  const counts = new Map<number, number>()
  for (const n of amounts) counts.set(n, (counts.get(n) ?? 0) + 1)
  const sorted = [...counts].map(([basics, decks]) => ({ basics, decks })).sort((x, y) => x.basics - y.basics)
  return {
    type,
    counts: sorted,
    mostCommon: sorted.filter(c => c.basics > 0).reduce((best, c) => (c.decks > best.decks ? c : best)),
    average: amounts.length ? amounts.reduce((sum, n) => sum + n, 0) / amounts.length : 0,
  }
}

/** Caminho da página de um comandante. */
export function commanderPath(commander: string): string {
  return `/comandante/${encodeURIComponent(commander)}`
}
