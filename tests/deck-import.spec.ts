import { describe, expect, it } from 'vitest'
import { archidektToArena, importDeckFromLink, parseDeckLink, type ArchidektDeck } from '../supabase/functions/_shared/deckImport'
import { parseArenaDecklist } from '../app/domain/decklist'
import realDeck from './fixtures/archidekt-deck.json'

/** Deck real do Archidekt (só os campos usados), com 1 comandante e 100 cartas. */
const archidekt = realDeck as ArchidektDeck

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('parseDeckLink', () => {
  it('reconhece o Archidekt com ou sem https, www, nome do deck e pela API', () => {
    for (const link of [
      'https://archidekt.com/decks/7031486/buffs_by_hans',
      'archidekt.com/decks/7031486',
      'https://www.archidekt.com/decks/7031486#maybeboard',
      'https://archidekt.com/api/decks/7031486/',
      '  https://archidekt.com/decks/7031486?tab=stats  ',
    ]) expect(parseDeckLink(link)).toEqual({ platform: 'archidekt', id: '7031486', url: 'https://archidekt.com/decks/7031486' })
  })

  it('reconhece Moxfield e LigaMagic (que não são buscados)', () => {
    expect(parseDeckLink('https://moxfield.com/decks/AbC-12_x')).toMatchObject({ platform: 'moxfield', id: 'AbC-12_x' })
    expect(parseDeckLink('https://www.moxfield.com/decks/AbC12/primer')).toMatchObject({ platform: 'moxfield', id: 'AbC12' })
    expect(parseDeckLink('https://www.ligamagic.com.br/?view=dks/deck&id=1234567')).toMatchObject({ platform: 'ligamagic', id: '1234567' })
    expect(parseDeckLink('ligamagic.com.br/?view=dks/deck&id=1')).toMatchObject({ platform: 'ligamagic' })
  })

  it('recusa texto que não é link de deck', () => {
    for (const text of ['', 'Sol Ring', '1 Sol Ring (C21) 263', 'https://scryfall.com/card/c21/263', 'https://archidekt.com/search/decks', 'archidekt.com/decks/abc'])
      expect(parseDeckLink(text)).toBeNull()
  })
})

describe('archidektToArena', () => {
  it('converte um deck real em lista válida, com nome, comandante e edição de cada carta', () => {
    const { name, decklist } = archidektToArena(archidekt)
    expect(name).toBe('Buffs by Hans')
    expect(decklist).toMatch(/^About\nName Buffs by Hans\n\nCommander\n1 Xyris, the Writhing Storm \(\w+\) \S+\n\nDeck\n/)
    expect(decklist).toContain('1 Thrash // Threat (RNA)')

    const parsed = parseArenaDecklist(decklist)
    expect(parsed.name).toBe('Buffs by Hans')
    expect(parsed.commanders).toEqual(['Xyris, the Writhing Storm'])
    expect(parsed.mainCount).toBe(100)
    expect(parsed.errors).toEqual([])
    expect(parsed.warnings).toEqual([])
  })

  it('deixa de fora maybeboard, sideboard e cartas apagadas; companion na seção própria', () => {
    const card = (name: string, extra: Partial<ArchidektDeck['cards'][number]> = {}) => ({
      quantity: 1, categories: ['Ramp'], card: { collectorNumber: '1', edition: { editioncode: 'abc' }, oracleCard: { name } }, ...extra,
    })
    const deck: ArchidektDeck = {
      name: 'Teste',
      categories: [
        { name: 'Commander', isPremier: true, includedInDeck: true },
        { name: 'Ramp', isPremier: false, includedInDeck: true },
        { name: 'Maybeboard', isPremier: false, includedInDeck: false },
        { name: 'Sideboard', isPremier: false, includedInDeck: false },
      ],
      cards: [
        card('Kinnan, Bonder Prodigy', { categories: ['Commander'] }),
        card('Lurrus of the Dream-Den', { categories: ['Sideboard'], companion: true }),
        card('Sol Ring'),
        card('Talvez', { categories: ['Maybeboard'] }),
        card('Reserva', { categories: ['Sideboard', 'Ramp'] }),
        card('Apagada', { deletedAt: '2024-01-01T00:00:00Z' }),
        card('Sem categoria', { categories: [] }),
        card('Sem edição', { card: { collectorNumber: null, edition: null, oracleCard: { name: 'Sem edição' } } }),
        { quantity: 30, categories: ['Land'], card: { collectorNumber: '89', edition: { editioncode: 'und' }, oracleCard: { name: 'Island' } } },
      ],
    }
    expect(archidektToArena(deck).decklist).toBe([
      'About', 'Name Teste', '',
      'Commander', '1 Kinnan, Bonder Prodigy (ABC) 1', '',
      'Companion', '1 Lurrus of the Dream-Den (ABC) 1', '',
      'Deck', '1 Sol Ring (ABC) 1', '1 Sem categoria (ABC) 1', '1 Sem edição', '30 Island (UND) 89',
    ].join('\n'))
  })
})

describe('importDeckFromLink', () => {
  it('busca o deck do Archidekt pela API e devolve a lista', async () => {
    const urls: string[] = []
    const res = await importDeckFromLink('https://archidekt.com/decks/7031486/buffs', async (url) => {
      urls.push(String(url))
      return jsonResponse(200, archidekt)
    })
    expect(urls).toEqual(['https://archidekt.com/api/decks/7031486/'])
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ platform: 'archidekt', name: 'Buffs by Hans' })
    expect(parseArenaDecklist(res.body.decklist!).mainCount).toBe(100)
  })

  it('explica como exportar no Moxfield e na LigaMagic, sem buscar nada', async () => {
    const neverFetch = async () => { throw new Error('não deveria buscar') }
    const mox = await importDeckFromLink('https://moxfield.com/decks/abc', neverFetch)
    expect(mox).toMatchObject({ status: 422, body: { platform: 'moxfield' } })
    expect(mox.body.error).toContain('Export → MTG Arena')
    const liga = await importDeckFromLink('https://www.ligamagic.com.br/?view=dks/deck&id=1', neverFetch)
    expect(liga).toMatchObject({ status: 422, body: { platform: 'ligamagic' } })
    expect(liga.body.error).toMatch(/^A LigaMagic não deixa.*Magic Arena \(MTGA\)/)
  })

  it('responde com erro em português para link inválido, deck privado, falha de rede e resposta estranha', async () => {
    expect((await importDeckFromLink(undefined, fetch)).status).toBe(400)
    expect((await importDeckFromLink('Sol Ring', fetch)).status).toBe(400)
    expect(await importDeckFromLink('archidekt.com/decks/1', async () => jsonResponse(404, { error: 'Deck not found.' })))
      .toMatchObject({ status: 404, body: { error: expect.stringContaining('privado') } })
    expect((await importDeckFromLink('archidekt.com/decks/1', async () => { throw new TypeError('fetch failed') })).status).toBe(502)
    expect((await importDeckFromLink('archidekt.com/decks/1', async () => jsonResponse(500, {}))).status).toBe(502)
    expect((await importDeckFromLink('archidekt.com/decks/1', async () => jsonResponse(200, { detail: 'x' }))).status).toBe(502)
  })
})
