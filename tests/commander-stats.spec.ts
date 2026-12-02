import { describe, expect, it } from 'vitest'
import { commanderPath, commanderSummary, compareByTournamentAndResult, listStats, playerRecords, type SeatRow } from '../app/domain/commanderStats'

const K = 'Kinnan, Bonder Prodigy'
const T = 'Tymna the Weaver + Thrasios, Triton Hero'

const seat = (tid: string, round: number, id: string, outcome: SeatRow['outcome']): SeatRow =>
  ({ tournament_id: tid, round_number: round, table_number: 1, entry_id: id, outcome })

describe('listStats', () => {
  const deck = (cards: string[]) => `Commander\n1 ${K} (IKO) 192\n\nDeck\n${cards.join('\n')}\n\nSideboard\n1 Pact of Negation\n5 Island`

  it('conta em quantas listas cada carta aparece, sem comandante, sideboard e básicos', () => {
    const result = listStats([
      deck(['1 Sol Ring (C21) 263', '1 Arcane Signet', '10 Island (UND) 89', '1 Fable of the Mirror-Breaker // Reflection of Kiki-Jiki']),
      deck(['1 Sol Ring', '1 Mystic Remora', '5 Snow-Covered Forest']),
      deck(['1 sol ring', '1 Arcane Signet', '1 Fable of the Mirror-Breaker']),
      'linha inválida',
    ])
    expect(result.total).toBe(3)
    expect(result.cards).toEqual([
      { name: 'Sol Ring', decks: 3 },
      { name: 'Arcane Signet', decks: 2 },
      { name: 'Fable of the Mirror-Breaker', decks: 2 },
      { name: 'Mystic Remora', decks: 1 },
    ])
  })

  it('distribui as listas pelo total de básicos e por tipo (snow conta como o comum)', () => {
    const result = listStats([
      deck(['1 Sol Ring', '20 Island', '10 Forest']),
      deck(['1 Sol Ring', '30 Island']),
      deck(['1 Sol Ring', '28 Island', '2 Snow-Covered Forest', '1 Wastes']),
      deck(['1 Sol Ring']),
      `Commander\n1 ${K}`,
    ])
    expect(result.total).toBe(4)
    expect(result.basics).toEqual([
      { type: 'total', average: 22.75, counts: [{ basics: 0, decks: 1 }, { basics: 30, decks: 2 }, { basics: 31, decks: 1 }] },
      { type: 'Island', average: 19.5, counts: [{ basics: 0, decks: 1 }, { basics: 20, decks: 1 }, { basics: 28, decks: 1 }, { basics: 30, decks: 1 }] },
      { type: 'Forest', average: 3, counts: [{ basics: 0, decks: 2 }, { basics: 2, decks: 1 }, { basics: 10, decks: 1 }] },
      { type: 'Wastes', average: 0.25, counts: [{ basics: 0, decks: 3 }, { basics: 1, decks: 1 }] },
    ])
  })
})

describe('commanderSummary', () => {
  it('soma inscrições e só os assentos com resultado', () => {
    const entries = [
      { player_id: 'p1', champion: true, top_cut_seed: 1 },
      { player_id: 'p1', champion: false, top_cut_seed: null },
      { player_id: 'p2', champion: false, top_cut_seed: 4 },
    ]
    const seats = [seat('t1', 1, 'a', 'win'), seat('t1', 2, 'a', 'loss'), seat('t1', 3, 'a', 'draw'), seat('t1', 4, 'a', 'bye'), seat('t1', 5, 'a', null)]
    expect(commanderSummary(entries, seats)).toEqual({ entries: 3, players: 2, titles: 1, topCuts: 2, matches: 3, wins: 1 })
  })
})

describe('playerRecords', () => {
  const entry = (tid: string, id: string, player: string, name: string, date: string, champion = false) =>
    ({ tournament_id: tid, id, player_id: player, name, champion, tournaments: { date } })
  it('soma torneios, títulos e V-E-D por jogador e ordena por torneios, depois taxa de vitória', () => {
    const entries = [
      entry('t1', 'a', 'p1', 'Ana', '2026-11-01'),
      entry('t2', 'a2', 'p1', 'Ana Souza', '2026-12-01', true),
      entry('t1', 'b', 'p2', 'Bruno', '2026-11-01'),
      entry('t2', 'c', 'p3', 'Caio', '2026-12-01'),
    ]
    const seats = [
      seat('t1', 1, 'a', 'loss'), seat('t1', 2, 'a', 'draw'), seat('t2', 1, 'a2', 'win'), seat('t2', 2, 'a2', 'win'), seat('t2', 3, 'a2', 'bye'),
      seat('t1', 1, 'b', 'win'), seat('t1', 2, 'b', 'win'),
      seat('t2', 1, 'outro', 'win'),
    ]
    expect(playerRecords(entries, seats)).toEqual([
      { player_id: 'p1', name: 'Ana Souza', tournaments: 2, titles: 1, matches: 4, wins: 2, draws: 1, losses: 1 },
      { player_id: 'p2', name: 'Bruno', tournaments: 1, titles: 0, matches: 2, wins: 2, draws: 0, losses: 0 },
      { player_id: 'p3', name: 'Caio', tournaments: 1, titles: 0, matches: 0, wins: 0, draws: 0, losses: 0 },
    ])
  })
})

describe('compareByTournamentAndResult', () => {
  it('torneio mais recente primeiro; dentro dele campeão, top cut e classificação', () => {
    const e = (tid: string, date: string, rank: number, seed: number | null = null, champion = false) =>
      ({ tournament_id: tid, rank, top_cut_seed: seed, champion, tournaments: { date } })
    const list = [
      e('t1', '2026-11-01', 1),
      e('t2', '2026-12-01', 2),
      e('t2', '2026-12-01', 5, 4),
      e('t2', '2026-12-01', 3, 3, true),
      e('t2', '2026-12-01', 1, 1),
    ].sort(compareByTournamentAndResult)
    expect(list.map(x => `${x.tournament_id}:${x.rank}`)).toEqual(['t2:3', 't2:1', 't2:5', 't2:2', 't1:1'])
  })
})

describe('commanderPath', () => {
  it('codifica vírgulas, espaços, + e barras', () => {
    expect(commanderPath(T)).toBe('/comandante/Tymna%20the%20Weaver%20%2B%20Thrasios%2C%20Triton%20Hero')
    expect(commanderPath('Esika, God of the Tree // The Prismatic Bridge')).toContain('%2F%2F')
  })
})
