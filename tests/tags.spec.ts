import { describe, expect, it } from 'vitest'
import { normalizeSettings } from '../app/domain/settings'
import { collectTags, hasTag, normalizeTag, normalizeTags, pickTags, TAG_PAGE_SIZE, TAG_SUGGESTIONS, tagKey } from '../app/domain/tags'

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

describe('seletor de tipos em páginas', () => {
  const many = Array.from({ length: 60 }, (_, i) => `Liga ${String(i).padStart(2, '0')}`)
  const keys = (tags: string[]) => tags.map(tagKey)

  it('sem banco: 25 por vez, sugestões primeiro', () => {
    const page1 = pickTags({ local: many, cloud: [], cloudDone: true, search: '', limit: TAG_PAGE_SIZE })
    expect(page1.items).toHaveLength(25)
    expect(page1.items.slice(0, 10)).toEqual([...TAG_SUGGESTIONS])
    expect(page1.items[10]).toBe('Liga 00')
    expect(page1.hasMore).toBe(true)
    const last = pickTags({ local: many, cloud: [], cloudDone: true, search: '', limit: 75 })
    expect(last.items).toHaveLength(70)
    expect(last.hasMore).toBe(false)
  })

  it('tipo do navegador só entra quando o banco chegou na posição dele', () => {
    const cloud = many.slice(0, 25)
    const src = { local: ['Amistoso', 'Zebra'], cloud, cloudCursor: tagKey(cloud[24]!), cloudDone: false, search: '', limit: 25 }
    const r = pickTags(src)
    expect(r.items).toContain('Amistoso')
    expect(r.items).not.toContain('Zebra')
    expect(keys(r.items.slice(10))).toEqual([...keys(r.items.slice(10))].sort())
    expect(r.needsCloud).toBe(false)
    expect(pickTags({ ...src, limit: 50 }).needsCloud).toBe(true)
    expect(pickTags({ ...src, cloudDone: true, limit: 75 }).items.at(-1)).toBe('Zebra')
  })

  it('antes da primeira página do banco, só as sugestões', () => {
    const r = pickTags({ local: ['Pauper'], cloud: [], cloudDone: false, search: '', limit: 25 })
    expect(r.items).toEqual([...TAG_SUGGESTIONS])
    expect(r.needsCloud).toBe(true)
  })

  it('a busca filtra sugestões e demais tipos, sem acento e sem caixa', () => {
    const r = pickTags({ local: ['Liga de Verão', 'Pauper'], cloud: [], cloudDone: true, search: 'VERAO', limit: 25 })
    expect(r.items).toEqual(['Liga de Verão'])
    expect(pickTags({ local: [], cloud: [], cloudDone: true, search: 'bracket', limit: 25 }).items).toHaveLength(5)
  })
})
