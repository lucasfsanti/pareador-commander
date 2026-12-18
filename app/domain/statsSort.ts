/**
 * Colunas ordenáveis das tabelas de Jogadores e Comandantes (página Eventos).
 * A ordem inicial é a mesma que o banco devolve: mais torneios / mais decks e,
 * no empate, o nome. Empates em qualquer coluna também caem no nome, de A a Z.
 */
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

const dateValue = (d: string | null) => (d ? Date.parse(d) : null)

export const PLAYER_COLUMNS: SortColumns<PlayerStatsRow, PlayerSortKey> = {
  name: { value: p => p.name, firstDir: 'asc' },
  tournaments: { value: p => p.tournaments },
  titles: { value: p => p.titles },
  top_cuts: { value: p => p.top_cuts },
  // V-E-D: mais vitórias; no empate, mais empates e menos derrotas.
  record: { value: p => [p.wins, p.draws, -p.losses] },
  // Aproveitamento; no empate, quem jogou mais mesas. Quem não jogou fica no fim.
  win_rate: { value: p => [winRate(p.wins, p.matches), p.matches] },
  last_played: { value: p => dateValue(p.last_played) },
}

export const COMMANDER_COLUMNS: SortColumns<CommanderStatsRow, CommanderSortKey> = {
  commander: { value: c => commanderLabel(c.commander), firstDir: 'asc' },
  entries: { value: c => c.entries },
  players: { value: c => c.players },
  titles: { value: c => c.titles },
  top_cuts: { value: c => c.top_cuts },
  win_rate: { value: c => [winRate(c.wins, c.matches), c.matches] },
}

export const PLAYER_SORT: SortState<PlayerSortKey> = { key: 'tournaments', dir: 'desc' }
export const COMMANDER_SORT: SortState<CommanderSortKey> = { key: 'entries', dir: 'desc' }

export function sortPlayers<T extends PlayerStatsRow>(rows: readonly T[], sort: SortState<string>): T[] {
  return sortRows<T, PlayerSortKey>(rows, PLAYER_COLUMNS, sort as SortState<PlayerSortKey>, (a, b) => compareText(a.name, b.name))
}

export function sortCommanders<T extends CommanderStatsRow>(rows: readonly T[], sort: SortState<string>): T[] {
  return sortRows<T, CommanderSortKey>(
    rows, COMMANDER_COLUMNS, sort as SortState<CommanderSortKey>,
    (a, b) => compareText(commanderLabel(a.commander), commanderLabel(b.commander)),
  )
}
