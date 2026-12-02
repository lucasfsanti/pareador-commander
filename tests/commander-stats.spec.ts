import { describe, expect, it } from 'vitest'
import { cardFrequency, commanderPath, headToHead, type SeatRow } from '../app/domain/commanderStats'

const K = 'Kinnan, Bonder Prodigy'
const N = 'Najeela, the Blade-Blossom'
const T = 'Tymna the Weaver + Thrasios, Triton Hero'
const R = 'Rograkh, Son of Rohgahh + Silas Renn, Seeker Adept'

function table(round: number, tableNumber: number, seats: [string | null, SeatRow['outcome']][], tid = 't1'): SeatRow[] {
  return seats.map(([commander, outcome], i) => ({
    tournament_id: tid, round_number: round, table_number: tableNumber, entry_id: `${round}-${tableNumber}-${i}`, outcome, commander,
  }))
}

describe('headToHead', () => {
  it('conta a mesa uma vez para cada adversário, com quem venceu', () => {
    const seats = [
      ...table(1, 1, [[K, 'win'], [N, 'loss'], [T, 'loss'], [R, 'loss']]),
      ...table(2, 1, [[K, 'loss'], [N, 'win'], [T, 'loss'], [null, 'loss']]),
      ...table(3, 2, [[K, 'loss'], [T, 'loss'], [R, 'win']]),
    ]
    expect(headToHead(K, seats)).toEqual([
      { opponent: T, matches: 3, wins: 1, opponentWins: 0, draws: 0 },
      { opponent: N, matches: 2, wins: 1, opponentWins: 1, draws: 0 },
      { opponent: R, matches: 2, wins: 1, opponentWins: 1, draws: 0 },
    ])
  })

  it('conta empates e ignora byes, mesas sem resultado, espelhos e outros torneios na mesma mesa', () => {
    const seats = [
      ...table(1, 1, [[K, 'draw'], [N, 'draw'], [T, 'draw'], [R, 'draw']]),
      ...table(1, 2, [[K, 'bye']]),
      ...table(2, 1, [[K, null], [N, null]]),
      ...table(3, 1, [[K, 'loss'], [K, 'win'], [N, 'loss']]),
      ...table(1, 1, [[N, 'win'], [T, 'loss']], 't2'),
    ]
    expect(headToHead(K, seats)).toEqual([
      { opponent: N, matches: 3, wins: 1, opponentWins: 0, draws: 1 },
      { opponent: R, matches: 1, wins: 0, opponentWins: 0, draws: 1 },
      { opponent: T, matches: 1, wins: 0, opponentWins: 0, draws: 1 },
    ])
  })

  it('o mesmo adversário duas vezes na mesa conta uma só', () => {
    const seats = table(1, 1, [[K, 'loss'], [N, 'loss'], [N, 'win'], [T, 'loss']])
    expect(headToHead(K, seats)[0]).toEqual({ opponent: N, matches: 1, wins: 0, opponentWins: 1, draws: 0 })
  })
})

describe('cardFrequency', () => {
  const deck = (cards: string[]) => `Commander\n1 ${K} (IKO) 192\n\nDeck\n${cards.join('\n')}\n\nSideboard\n1 Pact of Negation`
  it('conta em quantas listas cada carta aparece, sem comandante, sideboard e básicos', () => {
    const result = cardFrequency([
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
})

describe('commanderPath', () => {
  it('codifica vírgulas, espaços, + e barras', () => {
    expect(commanderPath(T)).toBe('/comandante/Tymna%20the%20Weaver%20%2B%20Thrasios%2C%20Triton%20Hero')
    expect(commanderPath('Esika, God of the Tree // The Prismatic Bridge')).toContain('%2F%2F')
  })
})
