/**
 * Estatísticas da página de um comandante (sem Vue, para testar):
 * retrospecto contra cada comandante que já sentou na mesma mesa e as cartas
 * mais frequentes nas listas.
 */
import { cardKey } from './commanders'
import { parseArenaDecklist } from './decklist'

/** Um assento numa mesa já jogada, com o comandante de quem sentou. */
export interface SeatRow {
  tournament_id: string
  round_number: number
  table_number: number
  entry_id: string
  outcome: 'win' | 'draw' | 'loss' | 'bye' | null
  commander: string | null
}

export interface HeadToHead {
  opponent: string
  /** Mesas em que os dois comandantes jogaram juntos. */
  matches: number
  /** Mesas vencidas pelo comandante da página. */
  wins: number
  /** Mesas vencidas pelo adversário. */
  opponentWins: number
  draws: number
}

/**
 * Retrospecto do comandante contra cada outro que já esteve na mesma mesa.
 * Numa mesa de 4, o comandante enfrenta os 3 de uma vez: a mesa conta uma vez
 * para cada adversário. Byes e mesas sem resultado ficam de fora. O espelho
 * (o mesmo comandante do outro lado da mesa) entra como adversário; como cada
 * assento conta, uma mesa com dois iguais conta duas vezes no espelho.
 */
export function headToHead(commander: string, seats: SeatRow[]): HeadToHead[] {
  const tables = new Map<string, SeatRow[]>()
  for (const s of seats) {
    if (s.outcome !== 'win' && s.outcome !== 'draw' && s.outcome !== 'loss') continue
    const key = `${s.tournament_id}|${s.round_number}|${s.table_number}`
    const list = tables.get(key)
    if (list) list.push(s)
    else tables.set(key, [s])
  }

  const rows = new Map<string, HeadToHead>()
  for (const table of tables.values()) {
    for (const me of table.filter(s => s.commander === commander)) {
      // Cada adversário conta uma vez por mesa, mesmo com dois iguais sentados.
      const opponents = new Map<string, SeatRow[]>()
      for (const s of table) {
        if (s === me || !s.commander) continue
        opponents.set(s.commander, [...(opponents.get(s.commander) ?? []), s])
      }
      for (const [opponent, theirSeats] of opponents) {
        const row = rows.get(opponent) ?? { opponent, matches: 0, wins: 0, opponentWins: 0, draws: 0 }
        row.matches++
        if (me.outcome === 'win') row.wins++
        else if (theirSeats.some(s => s.outcome === 'win')) row.opponentWins++
        else if (me.outcome === 'draw') row.draws++
        rows.set(opponent, row)
      }
    }
  }
  return [...rows.values()].sort((a, b) => b.matches - a.matches || b.wins - a.wins || a.opponent.localeCompare(b.opponent))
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

/** Números do topo da página, a partir das inscrições e dos assentos já filtrados. */
export function commanderSummary(
  commander: string,
  entries: { player_id: string; champion: boolean; top_cut_seed: number | null }[],
  seats: SeatRow[],
): CommanderSummary {
  const played = seats.filter(s => s.commander === commander && (s.outcome === 'win' || s.outcome === 'draw' || s.outcome === 'loss'))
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
 * Ordem: maior taxa de vitória; empate → mais mesas, depois nome.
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
    .sort((a, b) => rate(b) - rate(a) || b.matches - a.matches || a.name.localeCompare(b.name))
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

/** Terrenos básicos: aparecem em quase toda lista e não dizem nada sobre o deck. */
const BASIC_LANDS = new Set([
  'plains', 'island', 'swamp', 'mountain', 'forest', 'wastes',
  'snow-covered plains', 'snow-covered island', 'snow-covered swamp', 'snow-covered mountain', 'snow-covered forest', 'snow-covered wastes',
])

/**
 * Cartas mais presentes nas listas: em quantas listas cada carta do deck
 * principal aparece (sem o comandante, o sideboard e os terrenos básicos).
 * Cartas dupla-face contam pela face da frente.
 */
export function cardFrequency(decklists: string[]): { total: number; cards: CardCount[] } {
  const counts = new Map<string, CardCount>()
  let total = 0
  for (const text of decklists) {
    const deck = parseArenaDecklist(text)
    const names = new Map<string, string>()
    for (const c of deck.cards) {
      if (c.section !== 'deck') continue
      const name = c.name.split(/\s*\/\/\s*/)[0]!.trim()
      const key = cardKey(name)
      if (!BASIC_LANDS.has(key)) names.set(key, name)
    }
    if (!names.size) continue
    total++
    for (const [key, name] of names) {
      const row = counts.get(key)
      if (row) row.decks++
      else counts.set(key, { name, decks: 1 })
    }
  }
  const cards = [...counts.values()].sort((a, b) => b.decks - a.decks || a.name.localeCompare(b.name))
  return { total, cards }
}

export interface BasicLandCount {
  /** Total de terrenos básicos no deck. */
  basics: number
  /** Quantas listas usam esse total. */
  decks: number
}

/**
 * Quantos terrenos básicos as listas usam: para cada total (ex.: 30, 31, 32),
 * em quantas listas ele aparece. Listas sem básicos contam com 0.
 */
export function basicLandSpread(decklists: string[]): { total: number; counts: BasicLandCount[] } {
  const counts = new Map<number, number>()
  let total = 0
  for (const text of decklists) {
    const deck = parseArenaDecklist(text)
    const main = deck.cards.filter(c => c.section === 'deck')
    if (!main.length) continue
    total++
    const basics = main
      .filter(c => BASIC_LANDS.has(cardKey(c.name)))
      .reduce((sum, c) => sum + c.quantity, 0)
    counts.set(basics, (counts.get(basics) ?? 0) + 1)
  }
  return {
    total,
    counts: [...counts].map(([basics, decks]) => ({ basics, decks })).sort((a, b) => a.basics - b.basics),
  }
}

/** Caminho da página de um comandante. */
export function commanderPath(commander: string): string {
  return `/comandante/${encodeURIComponent(commander)}`
}
