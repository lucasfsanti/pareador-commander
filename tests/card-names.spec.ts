import { describe, expect, it } from 'vitest'
import {
  chunk, collectionBody, collectionNotFound, deckCardNames, nameKey, portugueseNotFound,
  portugueseQueries, PT_QUERY_MAX, withNameCheck,
} from '../app/domain/cardNames'
import { parseArenaDecklist } from '../app/domain/decklist'

describe('nomes das cartas', () => {
  it('confere as cartas que contam, com a face da frente e sem repetir', () => {
    const deck = parseArenaDecklist([
      'Commander', '1 Esika, God of the Tree // The Prismatic Bridge (KHM) 168',
      'Companion', '1 Jegantha, the Wellspring',
      'Deck', '1 Sol Ring *F*', '1 Fire // Ice', '30 Ilha', '1 sol ring',
      'Maybeboard', '1 Talvez',
      'Tokens', '1 Treasure',
    ].join('\n'))
    expect(deckCardNames(deck)).toEqual(['Esika, God of the Tree', 'Jegantha, the Wellspring', 'Sol Ring', 'Fire', 'Ilha'])
  })

  it('compara sem maiúsculas, acentos nem apóstrofo curvo', () => {
    expect(nameKey('Sphinx’s  Approach')).toBe(nameKey('sphinx\'s approach'))
    expect(nameKey('Planicie')).toBe(nameKey('Planície'))
    expect(nameKey('Planície'.normalize('NFD'))).toBe(nameKey('Planície'))
  })

  it('pede em lotes de até 75 nomes no /cards/collection e lê o not_found', () => {
    const names = Array.from({ length: 160 }, (_, i) => `Carta ${i}`)
    expect(chunk(names, 75).map(b => b.length)).toEqual([75, 75, 10])
    expect(collectionBody(['Sol Ring'])).toEqual({ identifiers: [{ name: 'Sol Ring' }] })
    expect(collectionNotFound(['Sol Ring', 'Anel Solar', 'Ilha'], { not_found: [{ name: 'Anel Solar' }, { name: 'Ilha' }] }))
      .toEqual(['Anel Solar', 'Ilha'])
  })

  it('monta as buscas em português sem passar do limite de caracteres', () => {
    expect(portugueseQueries(['Anel Solar', 'Ilha'])).toEqual([{ query: 'lang:pt (!"Anel Solar" or !"Ilha")', names: ['Anel Solar', 'Ilha'] }])
    const names = Array.from({ length: 100 }, (_, i) => `Uma carta com nome comprido ${i}`)
    const queries = portugueseQueries(names)
    expect(queries.length).toBeGreaterThan(1)
    expect(queries.every(q => q.query.length <= PT_QUERY_MAX)).toBe(true)
    expect(queries.flatMap(q => q.names)).toEqual(names)
  })

  it('acha os nomes em português pelo nome impresso, inclusive de cartas de duas faces', () => {
    const cards = [
      { name: 'Sol Ring', printed_name: 'Anel Solar' },
      { name: 'Plains', printed_name: 'Planície' },
      { name: 'Esika, God of the Tree // The Prismatic Bridge', card_faces: [{ printed_name: 'Esika, Deusa da Árvore' }, { printed_name: 'A Ponte Prismática' }] },
    ]
    expect(portugueseNotFound(['Anel Solar', 'planicie', 'Esika, Deusa da Árvore', 'Anel Solarr'], cards)).toEqual(['Anel Solarr'])
  })

  it('carta não encontrada é erro; conferindo ou sem internet é aviso', () => {
    const deck = parseArenaDecklist(`Commander\n1 Kinnan\nDeck\n97 Island\n1 Sol Rign (C21) 263 *F*\n1 Anel Solr\nMaybeboard\n1 Anel Solr`)
    expect(withNameCheck(deck, { status: 'done', unknown: [] })).toEqual(deck)
    expect(withNameCheck(deck, { status: 'done', unknown: ['Anel Solr', 'Sol Rign'] }).errors).toEqual([
      'Linha 5: “Sol Rign” não encontrada no Scryfall, em português ou inglês. Confira o nome.',
      'Linha 6: “Anel Solr” não encontrada no Scryfall, em português ou inglês. Confira o nome.',
    ])
    expect(withNameCheck(deck, { status: 'done', unknown: ['Anel Solr', 'Sol Rign'] }).lineIssues).toEqual([
      { line: 5, note: 'carta não encontrada' },
      { line: 6, note: 'carta não encontrada' },
    ])
    expect(withNameCheck(deck, { status: 'checking' })).toMatchObject({ errors: [], warnings: ['Conferindo os nomes das cartas no Scryfall…'] })
    expect(withNameCheck(deck, { status: 'failed' }).errors).toEqual([])
    expect(withNameCheck(deck, { status: 'failed' }).warnings[0]).toMatch(/Não foi possível conferir/)
  })
})
