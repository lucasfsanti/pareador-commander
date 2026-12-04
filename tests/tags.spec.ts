import { describe, expect, it } from 'vitest'
import { normalizeSettings } from '../app/domain/settings'
import { collectTags, hasTag, normalizeTag, normalizeTags, TAG_SUGGESTIONS } from '../app/domain/tags'

describe('tags do torneio', () => {
  it('limpa espaços e usa a grafia da sugestão', () => {
    expect(normalizeTag('  cedh ')).toBe('cEDH')
    expect(normalizeTag('bracket   3')).toBe('Bracket 3')
    expect(normalizeTag('Liga  de  Verão')).toBe('Liga de Verão')
    expect(normalizeTag('x'.repeat(40))).toHaveLength(30)
  })

  it('tira repetidas (maiúsculas e acentos), vazias e passa de 8', () => {
    expect(normalizeTags(['cEDH', 'CEDH', '', '  ', 'Liga Verão', 'liga verao'])).toEqual(['cEDH', 'Liga Verão'])
    expect(normalizeTags(Array.from({ length: 12 }, (_, i) => `t${i}`))).toHaveLength(8)
    expect(normalizeTags(undefined)).toEqual([])
  })

  it('filtra sem diferenciar maiúsculas; sem tag escolhida, tudo passa', () => {
    expect(hasTag(['cEDH', 'Evento'], 'cedh')).toBe(true)
    expect(hasTag(['Casual'], 'cEDH')).toBe(false)
    expect(hasTag(undefined, 'cEDH')).toBe(false)
    expect(hasTag(undefined, undefined)).toBe(true)
  })

  it('junta as tags usadas: sugestões na ordem delas, depois as outras', () => {
    expect(collectTags([['Liga', 'Bracket 3'], ['cedh'], null, ['Bracket 1', 'Amistoso']]))
      .toEqual(['cEDH', 'Bracket 1', 'Bracket 3', 'Amistoso', 'Liga'])
  })

  it('o catálogo não tem o limite de 8 tipos do torneio', () => {
    const all = collectTags([[...TAG_SUGGESTIONS], ['Pauper', 'Liga Vintage']])
    expect(all).toEqual([...TAG_SUGGESTIONS, 'Liga Vintage', 'Pauper'])
  })

  it('torneios antigos ficam sem tags', () => {
    expect(normalizeSettings({}).tags).toEqual([])
    expect(normalizeSettings({ tags: ['casual', 'Casual'] }).tags).toEqual(['Casual'])
  })
})
