import { describe, expect, it } from 'vitest'
import { deckKey, savedDecks, type DeckUse } from '../app/domain/deckHistory'

const KINNAN = 'Commander\n1 Kinnan, Bonder Prodigy (IKO) 192\n\nDeck\n1 Sol Ring (C21) 263\n1 Arcane Signet (ELD) 331\n30 Island (UND) 89\n'
const KINNAN_REEXPORT = 'commander\n1 Kinnan, Bonder Prodigy\ndeck\n1 Arcane Signet (CMM) 1\n30 Island\n1 Sol Ring (LTC) 9\n'
const KINNAN_OTHER = 'Commander\n1 Kinnan, Bonder Prodigy\nDeck\n1 Sol Ring\n1 Mana Crypt\n30 Island\n'
const TYMNA = 'Commander\n1 Tymna the Weaver\n1 Thrasios, Triton Hero\nDeck\n1 Sol Ring\n'

const use = (tournamentId: string, date: string | null, decklist: string | null, commander: string | null = null): DeckUse =>
  ({ tournamentId, tournamentName: `Torneio ${tournamentId}`, date, decklist, commander })

describe('deckKey', () => {
  it('ignora coleção, número, ordem e maiúsculas', () => {
    expect(deckKey(KINNAN_REEXPORT)).toBe(deckKey(KINNAN))
  })

  it('outra carta é outra lista', () => {
    expect(deckKey(KINNAN_OTHER)).not.toBe(deckKey(KINNAN))
  })

  it('ignora sideboard', () => {
    expect(deckKey(`${KINNAN}\nSideboard\n1 Mana Drain`)).toBe(deckKey(KINNAN))
  })
})

describe('savedDecks', () => {
  it('junta a mesma lista e mostra o último torneio em que foi inscrita; a mais recente vem antes', () => {
    const decks = savedDecks([
      use('t3', '2026-11-20', KINNAN_REEXPORT, 'Kinnan, Bonder Prodigy'),
      use('t1', '2026-09-01', KINNAN, 'Kinnan, Bonder Prodigy'),
      use('t2', '2026-10-15', TYMNA, 'Tymna the Weaver + Thrasios, Triton Hero'),
    ])
    expect(decks.map(d => [d.commander, d.lastTournament])).toEqual([
      ['Kinnan, Bonder Prodigy', { id: 't3', name: 'Torneio t3', date: '2026-11-20' }],
      ['Tymna the Weaver + Thrasios, Triton Hero', { id: 't2', name: 'Torneio t2', date: '2026-10-15' }],
    ])
    // O texto é o do uso mais recente.
    expect(decks[0]!.decklist).toBe(KINNAN_REEXPORT.trim())
  })

  it('deixa de fora o torneio atual, usos sem lista e repetições do mesmo torneio', () => {
    const decks = savedDecks([
      use('atual', '2026-12-10', KINNAN_OTHER),
      use('t1', '2026-09-01', KINNAN),
      use('t1', '2026-09-01', KINNAN),
      use('t2', '2026-10-01', null),
      use('t3', '2026-10-02', '   '),
    ], 'atual')
    expect(decks).toHaveLength(1)
    expect(decks[0]!.lastTournament.id).toBe('t1')
  })

  it('leva o link do deck do uso mais recente que tem link', () => {
    const decks = savedDecks([
      { ...use('t1', '2026-09-01', KINNAN), deckUrl: 'https://moxfield.com/decks/antigo' },
      { ...use('t2', '2026-10-01', KINNAN_REEXPORT), deckUrl: 'https://moxfield.com/decks/novo' },
      use('t3', '2026-11-01', KINNAN),
      use('t4', '2026-08-01', TYMNA),
    ])
    expect(decks.map(d => d.deckUrl)).toEqual(['https://moxfield.com/decks/novo', undefined])
  })

  it('sem comandante gravado, usa o da lista', () => {
    expect(savedDecks([use('t1', '2026-09-01', TYMNA)])[0]!.commander).toBe('Tymna the Weaver + Thrasios, Triton Hero')
  })

  it('torneios sem data vão para o fim e não contam como o último uso', () => {
    const decks = savedDecks([use('t1', null, TYMNA), use('t2', '2026-01-01', KINNAN), use('t3', null, KINNAN)])
    expect(decks.map(d => d.lastTournament.id)).toEqual(['t2', 't1'])
  })
})
