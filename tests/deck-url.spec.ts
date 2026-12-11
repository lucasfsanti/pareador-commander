import { describe, expect, it } from 'vitest'
import { checkDeckUrl, DECK_URL_ERROR, deckSiteName, looksLikeDeckUrl, normalizeDeckUrl } from '../app/domain/deckUrl'
import { decklistsText } from '../app/domain/exporters'
import type { Player } from '../app/domain/types'

describe('link do deck', () => {
  it('em branco é válido (sem link)', () => {
    expect(checkDeckUrl('')).toEqual({ ok: true, url: undefined })
    expect(checkDeckUrl('   ')).toEqual({ ok: true, url: undefined })
    expect(checkDeckUrl(undefined)).toEqual({ ok: true, url: undefined })
  })

  it('tira os espaços das pontas e completa o https://', () => {
    expect(normalizeDeckUrl('  https://moxfield.com/decks/abc  ')).toBe('https://moxfield.com/decks/abc')
    expect(normalizeDeckUrl('moxfield.com/decks/abc')).toBe('https://moxfield.com/decks/abc')
    expect(normalizeDeckUrl('www.ligamagic.com.br/?view=dks/deck&id=1')).toBe('https://www.ligamagic.com.br/?view=dks/deck&id=1')
  })

  it('recusa o que não é endereço de site', () => {
    for (const text of ['javascript:alert(1)', 'ftp://x.com/a', 'moxfield', 'https://moxfield .com/x', 'Kinnan, Bonder Prodigy', `https://x.com/${'a'.repeat(500)}`])
      expect(checkDeckUrl(text), text).toEqual({ ok: false, error: DECK_URL_ERROR })
  })

  it('reconhece um link colado no lugar da lista', () => {
    expect(looksLikeDeckUrl(' https://archidekt.com/decks/123/kinnan \n')).toBe(true)
    expect(looksLikeDeckUrl('www.moxfield.com/decks/abc')).toBe(true)
    expect(looksLikeDeckUrl('Commander\n1 Kinnan, Bonder Prodigy')).toBe(false)
    expect(looksLikeDeckUrl('1 Sol Ring')).toBe(false)
  })

  it('nome do site para o botão', () => {
    expect(deckSiteName('https://www.moxfield.com/decks/abc')).toBe('Moxfield')
    expect(deckSiteName('https://archidekt.com/decks/1')).toBe('Archidekt')
    expect(deckSiteName('https://www.ligamagic.com.br/?view=dks/deck&id=1')).toBe('LigaMagic')
    expect(deckSiteName('https://meusite.com.br/deck')).toBe('meusite.com.br')
  })

  it('vai junto no arquivo das listas', () => {
    const p = (name: string, extra: Partial<Player>): Player => ({ id: name, name, source: 'manual', seed: 0, ...extra })
    expect(decklistsText([
      p('Ana', { commander: 'Kinnan', decklist: '1 Sol Ring', deckUrl: 'https://moxfield.com/decks/a' }),
      p('Bia', { deckUrl: 'https://archidekt.com/decks/1' }),
      p('Caio', {}),
    ])).toBe('==== Ana — Kinnan ====\nLink: https://moxfield.com/decks/a\n1 Sol Ring\n\n==== Bia ====\nLink: https://archidekt.com/decks/1\n')
  })
})
