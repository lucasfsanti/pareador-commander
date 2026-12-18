/**
 * Colunas ordenáveis das tabelas de estatísticas: Jogadores e Comandantes
 * (página Eventos) e, na página de um comandante, "Contra cada comandante" e
 * Jogadores. Todas abrem pelo aproveitamento (win rate), do maior para o menor.
 * Empates em qualquer coluna caem no nome, de A a Z.
 */
import type { Matchup, PlayerRecord } from './commanderStats'
import { commanderLabel } from './commanders'
import { compareText, sortRows, winRate, type SortColumns, type SortState } from './tableSort'

/** Uma linha de `player_stats` (ou `player_stats_for`). */
export interface PlayerStatsRow {
  name: string
  tournaments: number
  titles: number
  top_cuts: number
  last_played: string | null
  matches: number
  wins: number
  draws: number
  losses: number
}

/** Uma linha de `commander_stats` (ou `commander_stats_for`). */
export interface CommanderStatsRow {
  commander: string
  entries: number
  players: number
  titles: number
  top_cuts: number
  matches: number
  wins: number
}

export type PlayerSortKey = 'name' | 'tournaments' | 'titles' | 'top_cuts' | 'record' | 'win_rate' | 'last_played'
export type CommanderSortKey = 'commander' | 'entries' | 'players' | 'titles' | 'top_cuts' | 'win_rate'

/**
 * Desempate das colunas de vitórias e aproveitamento (não do V-E-D): quem jogou mais mesas vem
 * antes, nos dois sentidos (no menor aproveitamento, o mais confirmado primeiro).
 */
const MORE_MATCHES = [{ value: (r: { matches: number }) => r.matches, dir: 'desc' as const }]

const dateValue = (d: string | null) => (d ? Date.parse(d) : null)

export const PLAYER_COLUMNS: SortColumns<PlayerStatsRow, PlayerSortKey> = {
  name: { value: p => p.name, firstDir: 'asc' },
  tournaments: { value: p => p.tournaments },
  titles: { value: p => p.titles },
  top_cuts: { value: p => p.top_cuts },
  // V-E-D: mais vitórias; no empate, mais empates e menos derrotas. (Mesas não desempatam
  // aqui: com V, E e D iguais, as mesas também são iguais.)
  record: { value: p => [p.wins, p.draws, -p.losses] },
  // Aproveitamento; no empate, quem jogou mais mesas. Quem não jogou fica no fim.
  win_rate: { value: p => winRate(p.wins, p.matches), then: MORE_MATCHES },
  last_played: { value: p => dateValue(p.last_played) },
}

export const COMMANDER_COLUMNS: SortColumns<CommanderStatsRow, CommanderSortKey> = {
  commander: { value: c => commanderLabel(c.commander), firstDir: 'asc' },
  entries: { value: c => c.entries },
  players: { value: c => c.players },
  titles: { value: c => c.titles },
  top_cuts: { value: c => c.top_cuts },
  win_rate: { value: c => winRate(c.wins, c.matches), then: MORE_MATCHES },
}

export const PLAYER_SORT: SortState<PlayerSortKey> = { key: 'win_rate', dir: 'desc' }
export const COMMANDER_SORT: SortState<CommanderSortKey> = { key: 'win_rate', dir: 'desc' }

export function sortPlayers<T extends PlayerStatsRow>(rows: readonly T[], sort: SortState<string>): T[] {
  return sortRows<T, PlayerSortKey>(rows, PLAYER_COLUMNS, sort as SortState<PlayerSortKey>, (a, b) => compareText(a.name, b.name))
}

export function sortCommanders<T extends CommanderStatsRow>(rows: readonly T[], sort: SortState<string>): T[] {
  return sortRows<T, CommanderSortKey>(
    rows, COMMANDER_COLUMNS, sort as SortState<CommanderSortKey>,
    (a, b) => compareText(commanderLabel(a.commander), commanderLabel(b.commander)),
  )
}

// ---------- página de um comandante ----------

export type MatchupSortKey = 'opponent' | 'matches' | 'wins' | 'opponent_wins' | 'draws' | 'win_rate'
export type CommanderPlayerSortKey = 'name' | 'tournaments' | 'titles' | 'record' | 'win_rate'

/** "Contra cada comandante". Mesas desempata como no banco (mais mesas, depois mais vitórias). */
export const MATCHUP_COLUMNS: SortColumns<Matchup, MatchupSortKey> = {
  opponent: { value: m => commanderLabel(m.opponent), firstDir: 'asc' },
  matches: { value: m => [m.matches, m.wins] },
  wins: { value: m => m.wins, then: MORE_MATCHES },
  opponent_wins: { value: m => m.opponent_wins },
  draws: { value: m => m.draws },
  win_rate: { value: m => winRate(m.wins, m.matches), then: MORE_MATCHES },
}
export const MATCHUP_SORT: SortState<MatchupSortKey> = { key: 'win_rate', dir: 'desc' }

export function sortMatchups(rows: readonly Matchup[], sort: SortState<string>): Matchup[] {
  return sortRows<Matchup, MatchupSortKey>(
    rows, MATCHUP_COLUMNS, sort as SortState<MatchupSortKey>,
    (a, b) => compareText(commanderLabel(a.opponent), commanderLabel(b.opponent)),
  )
}

/** Jogadores do comandante. Torneios desempata como `playerRecords` (aproveitamento, mesas). */
export const COMMANDER_PLAYER_COLUMNS: SortColumns<PlayerRecord, CommanderPlayerSortKey> = {
  name: { value: p => p.name, firstDir: 'asc' },
  tournaments: { value: p => [p.tournaments, winRate(p.wins, p.matches), p.matches] },
  titles: { value: p => p.titles },
  record: { value: p => [p.wins, p.draws, -p.losses] },
  win_rate: { value: p => winRate(p.wins, p.matches), then: MORE_MATCHES },
}
export const COMMANDER_PLAYER_SORT: SortState<CommanderPlayerSortKey> = { key: 'win_rate', dir: 'desc' }

export function sortCommanderPlayers(rows: readonly PlayerRecord[], sort: SortState<string>): PlayerRecord[] {
  return sortRows<PlayerRecord, CommanderPlayerSortKey>(
    rows, COMMANDER_PLAYER_COLUMNS, sort as SortState<CommanderPlayerSortKey>, (a, b) => compareText(a.name, b.name),
  )
}
