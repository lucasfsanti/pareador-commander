import { describe, expect, it } from 'vitest'
import { deckKey, savedDecks, type DeckUse } from '../app/domain/deckHistory'

const KINNAN = 'Commander\n1 Kinnan, Bonder Prodigy (IKO) 192\n\nDeck\n1 Sol Ring (C21) 263\n1 Arcane Signet (ELD) 331\n30 Island (UND) 89\n'
const KINNAN_REEXPORT = 'commander\n1 Kinnan, Bonder Prodigy\ndeck\n1 Arcane Signet (CMM) 1\n30 Island\n1 Sol Ring (LTC) 9\n'
const KINNAN_OTHER = 'Commander\n1 Kinnan, Bonder Prodigy\nDeck\n1 Sol Ring\n1 Mana Crypt\n30 Island\n'
const TYMNA = 'Commander\n1 Tymna the Weaver\n1 Thrasios, Triton Hero\nDeck\n1 Sol Ring\n'

const use = (tournamentId: string, date: string | null, decklist: string | null, commander: string | null = null): DeckUse =>
  ({ tournamentId, date, decklist, commander })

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
  it('junta a mesma lista e data pela primeira inscrição; a mais usada recentemente vem antes', () => {
    const decks = savedDecks([
      use('t3', '2026-11-20', KINNAN_REEXPORT, 'Kinnan, Bonder Prodigy'),
      use('t1', '2026-09-01', KINNAN, 'Kinnan, Bonder Prodigy'),
      use('t2', '2026-10-15', TYMNA, 'Tymna the Weaver + Thrasios, Triton Hero'),
    ])
    expect(decks.map(d => [d.commander, d.createdOn, d.lastUsedOn, d.uses])).toEqual([
      ['Kinnan, Bonder Prodigy', '2026-09-01', '2026-11-20', 2],
      ['Tymna the Weaver + Thrasios, Triton Hero', '2026-10-15', '2026-10-15', 1],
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
    expect(decks[0]!.uses).toBe(1)
  })

  it('sem comandante gravado, usa o da lista', () => {
    expect(savedDecks([use('t1', '2026-09-01', TYMNA)])[0]!.commander).toBe('Tymna the Weaver + Thrasios, Triton Hero')
  })

  it('torneios sem data vão para o fim', () => {
    const decks = savedDecks([use('t1', null, TYMNA), use('t2', '2026-01-01', KINNAN)])
    expect(decks.map(d => d.createdOn)).toEqual(['2026-01-01', null])
  })
})
