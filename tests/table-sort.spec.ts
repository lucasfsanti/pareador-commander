import { describe, expect, it } from 'vitest'
import { nextSort, sortRows } from '../app/domain/tableSort'
import type { Matchup, PlayerRecord } from '../app/domain/commanderStats'
import {
  COMMANDER_PLAYER_SORT, COMMANDER_SORT, MATCHUP_SORT, PLAYER_SORT,
  sortCommanderPlayers, sortCommanders, sortMatchups, sortPlayers, type CommanderStatsRow, type PlayerStatsRow,
} from '../app/domain/statsSort'

function player(name: string, p: Partial<PlayerStatsRow> = {}): PlayerStatsRow {
  return { name, tournaments: 1, titles: 0, top_cuts: 0, last_played: '2026-12-01', matches: 4, wins: 1, draws: 0, losses: 3, ...p }
}
function commander(name: string, c: Partial<CommanderStatsRow> = {}): CommanderStatsRow {
  return { commander: name, entries: 1, players: 1, titles: 0, top_cuts: 0, matches: 4, wins: 1, ...c }
}
const names = (rows: PlayerStatsRow[]) => rows.map(r => r.name)

describe('ordenar pelo cabeçalho', () => {
  it('primeiro clique no sentido da coluna, o seguinte inverte', () => {
    const s = nextSort({ key: 'tournaments', dir: 'desc' }, 'name', 'asc')
    expect(s).toEqual({ key: 'name', dir: 'asc' })
    expect(nextSort(s, 'name', 'asc')).toEqual({ key: 'name', dir: 'desc' })
    expect(nextSort(nextSort(s, 'name', 'asc'), 'name', 'asc')).toEqual({ key: 'name', dir: 'asc' })
    expect(nextSort(s, 'wins')).toEqual({ key: 'wins', dir: 'desc' })
  })

  it('não muda a lista original e mantém a ordem dos empatados sem desempate', () => {
    const rows = [{ id: 'a', n: 1 }, { id: 'b', n: 2 }, { id: 'c', n: 1 }]
    const sorted = sortRows(rows, { n: { value: r => r.n } }, { key: 'n', dir: 'asc' })
    expect(sorted.map(r => r.id)).toEqual(['a', 'c', 'b'])
    expect(rows.map(r => r.id)).toEqual(['a', 'b', 'c'])
  })

  it('linhas sem valor ficam no fim nos dois sentidos', () => {
    const rows = [{ id: 'x', n: null }, { id: 'a', n: 1 }, { id: 'b', n: 2 }]
    const cols = { n: { value: (r: { n: number | null }) => r.n } }
    expect(sortRows(rows, cols, { key: 'n', dir: 'asc' }).map(r => r.id)).toEqual(['a', 'b', 'x'])
    expect(sortRows(rows, cols, { key: 'n', dir: 'desc' }).map(r => r.id)).toEqual(['b', 'a', 'x'])
  })

  it('nomes em ordem alfabética sem diferenciar acentos e maiúsculas', () => {
    const rows = [player('Érico'), player('ana'), player('Bruno'), player('Eduardo')]
    expect(names(sortPlayers(rows, { key: 'name', dir: 'asc' }))).toEqual(['ana', 'Bruno', 'Eduardo', 'Érico'])
    expect(names(sortPlayers(rows, { key: 'name', dir: 'desc' }))).toEqual(['Érico', 'Eduardo', 'Bruno', 'ana'])
  })
})

describe('tabela de Jogadores', () => {
  it('abre pelo aproveitamento, do maior para o menor', () => {
    const rows = [player('Caio', { wins: 1, matches: 4 }), player('Bia', { wins: 3, matches: 4 }), player('Ana', { wins: 2, matches: 8 }), player('Davi', { wins: 0, matches: 0 })]
    expect(PLAYER_SORT).toEqual({ key: 'win_rate', dir: 'desc' })
    expect(names(sortPlayers(rows, PLAYER_SORT))).toEqual(['Bia', 'Ana', 'Caio', 'Davi'])
  })

  it('torneios: mais torneios e, no empate, o nome', () => {
    const rows = [player('Caio', { tournaments: 2 }), player('Bia', { tournaments: 5 }), player('Ana', { tournaments: 2 })]
    expect(names(sortPlayers(rows, { key: 'tournaments', dir: 'desc' }))).toEqual(['Bia', 'Ana', 'Caio'])
  })

  it('empate em qualquer coluna cai no nome de A a Z, nos dois sentidos', () => {
    const rows = [player('Caio', { titles: 1 }), player('Ana', { titles: 1 }), player('Bia', { titles: 3 })]
    expect(names(sortPlayers(rows, { key: 'titles', dir: 'desc' }))).toEqual(['Bia', 'Ana', 'Caio'])
    expect(names(sortPlayers(rows, { key: 'titles', dir: 'asc' }))).toEqual(['Ana', 'Caio', 'Bia'])
  })

  it('aproveitamento: mais mesas desempata nos dois sentidos e quem não jogou fica no fim', () => {
    const rows = [
      player('Sem mesas', { matches: 0, wins: 0, losses: 0 }),
      player('Metade 2', { matches: 2, wins: 1, losses: 1 }),
      player('Metade 8', { matches: 8, wins: 4, losses: 4 }),
      player('Tudo', { matches: 3, wins: 3, losses: 0 }),
    ]
    expect(names(sortPlayers(rows, { key: 'win_rate', dir: 'desc' }))).toEqual(['Tudo', 'Metade 8', 'Metade 2', 'Sem mesas'])
    expect(names(sortPlayers(rows, { key: 'win_rate', dir: 'asc' }))).toEqual(['Metade 8', 'Metade 2', 'Tudo', 'Sem mesas'])
  })

  it('V-E-D: mais vitórias, depois mais empates, depois menos derrotas', () => {
    const rows = [
      player('A', { wins: 3, draws: 0, losses: 1, matches: 4 }),
      player('B', { wins: 3, draws: 1, losses: 5, matches: 9 }),
      player('C', { wins: 3, draws: 1, losses: 2, matches: 6 }),
      player('D', { wins: 5, draws: 0, losses: 9, matches: 14 }),
    ]
    expect(names(sortPlayers(rows, { key: 'record', dir: 'desc' }))).toEqual(['D', 'C', 'B', 'A'])
    expect(names(sortPlayers(rows, { key: 'record', dir: 'asc' }))).toEqual(['A', 'B', 'C', 'D'])
  })

  it('último torneio: mais recente primeiro, sem data no fim', () => {
    const rows = [player('Velho', { last_played: '2026-02-01' }), player('Nunca', { last_played: null }), player('Novo', { last_played: '2026-12-10' })]
    expect(names(sortPlayers(rows, { key: 'last_played', dir: 'desc' }))).toEqual(['Novo', 'Velho', 'Nunca'])
    expect(names(sortPlayers(rows, { key: 'last_played', dir: 'asc' }))).toEqual(['Velho', 'Novo', 'Nunca'])
  })
})

describe('tabela de Comandantes', () => {
  it('abre pelo aproveitamento; decks desempata pelo nome mostrado', () => {
    expect(COMMANDER_SORT).toEqual({ key: 'win_rate', dir: 'desc' })
    const rows = [commander('Tymna the Weaver // Kraum, Ludevic\'s Opus', { entries: 2 }), commander('Atraxa, Grand Unifier', { entries: 2 }), commander('Najeela, the Blade-Blossom', { entries: 4 })]
    expect(sortCommanders(rows, { key: 'entries', dir: 'desc' }).map(c => c.commander)).toEqual([
      'Najeela, the Blade-Blossom', 'Atraxa, Grand Unifier', 'Tymna the Weaver // Kraum, Ludevic\'s Opus',
    ])
  })

  it('ordena por jogadores, títulos, top cuts e aproveitamento', () => {
    const a = commander('A', { players: 3, titles: 0, top_cuts: 2, matches: 10, wins: 5 })
    const b = commander('B', { players: 1, titles: 2, top_cuts: 1, matches: 4, wins: 3 })
    const c = commander('C', { players: 2, titles: 1, top_cuts: 0, matches: 0, wins: 0 })
    const by = (key: string, dir: 'asc' | 'desc' = 'desc') => sortCommanders([a, b, c], { key, dir }).map(r => r.commander).join('')
    expect(by('players')).toBe('ACB')
    expect(by('titles')).toBe('BCA')
    expect(by('top_cuts')).toBe('ABC')
    expect(by('win_rate')).toBe('BAC')
    expect(by('win_rate', 'asc')).toBe('ABC')
  })
})

describe('página de um comandante', () => {
  const m = (opponent: string, matches: number, wins: number, opponent_wins = 0, draws = 0): Matchup => ({ opponent, matches, wins, opponent_wins, draws })

  it('"Contra cada comandante" abre pelo win rate; mesas desempata como o banco', () => {
    const rows = [m('Kinnan, Bonder Prodigy', 4, 1), m('Atraxa, Grand Unifier', 6, 2), m('Najeela, the Blade-Blossom', 4, 3)]
    expect(sortMatchups(rows, MATCHUP_SORT).map(r => r.opponent)).toEqual([
      'Najeela, the Blade-Blossom', 'Atraxa, Grand Unifier', 'Kinnan, Bonder Prodigy',
    ])
    expect(sortMatchups(rows, { key: 'matches', dir: 'desc' }).map(r => r.opponent)).toEqual([
      'Atraxa, Grand Unifier', 'Najeela, the Blade-Blossom', 'Kinnan, Bonder Prodigy',
    ])
  })

  it('win rate do menor para o maior mostra os piores confrontos primeiro', () => {
    const rows = [m('A', 10, 5, 3), m('B', 4, 0, 4), m('C', 2, 2), m('D', 8, 2, 5, 1), m('E', 12, 0, 9)]
    // B e E têm 0%: E (12 mesas) vem antes de B (4 mesas) nos dois sentidos.
    expect(sortMatchups(rows, { key: 'win_rate', dir: 'asc' }).map(r => r.opponent).join('')).toBe('EBDAC')
    expect(sortMatchups(rows, { key: 'win_rate', dir: 'desc' }).map(r => r.opponent).join('')).toBe('CADEB')
    // Vitórias: C e D têm 2; D jogou mais mesas.
    expect(sortMatchups(rows, { key: 'wins', dir: 'desc' }).map(r => r.opponent).join('')).toBe('ADCEB')
    expect(sortMatchups(rows, { key: 'wins', dir: 'asc' }).map(r => r.opponent).join('')).toBe('EBDCA')
    expect(sortMatchups(rows, { key: 'opponent_wins', dir: 'desc' }).map(r => r.opponent).join('')).toBe('EDBAC')
    expect(sortMatchups(rows, { key: 'draws', dir: 'desc' }).map(r => r.opponent).join('')).toBe('DABCE')
  })

  it('jogadores do comandante abrem pelo aproveitamento; torneios desempata como playerRecords', () => {
    const p = (name: string, tournaments: number, matches: number, wins: number, titles = 0): PlayerRecord =>
      ({ player_id: name, name, tournaments, titles, matches, wins, draws: 0, losses: matches - wins })
    const rows = [p('Caio', 2, 8, 2), p('Ana', 2, 8, 4), p('Bia', 1, 4, 4, 1), p('Davi', 3, 12, 3)]
    expect(sortCommanderPlayers(rows, COMMANDER_PLAYER_SORT).map(r => r.name)).toEqual(['Bia', 'Ana', 'Davi', 'Caio'])
    expect(sortCommanderPlayers(rows, { key: 'tournaments', dir: 'desc' }).map(r => r.name)).toEqual(['Davi', 'Ana', 'Caio', 'Bia'])
    expect(sortCommanderPlayers(rows, { key: 'titles', dir: 'desc' }).map(r => r.name)).toEqual(['Bia', 'Ana', 'Caio', 'Davi'])
  })
})
