import { describe, expect, it } from 'vitest'
import { juntarLidas, lerLidas, NOVIDADES, type Novidade, novidadesNaoLidas, ordenarNovidades } from '../app/domain/novidades'

const aviso = (id: string): Novidade => ({ id, titulo: id, itens: [{ titulo: 'Item', texto: 'texto' }] })
const lista = [aviso('2026-12-12'), aviso('2026-12-20'), aviso('2026-12-15'), aviso('2026-12-20-b')]

describe('avisos de novidades', () => {
  it('sem nada lido, todos os avisos, do mais recente para o mais antigo', () => {
    expect(novidadesNaoLidas(lista, []).map(n => n.id)).toEqual(['2026-12-20-b', '2026-12-20', '2026-12-15', '2026-12-12'])
  })

  it('aviso novo aparece junto dos antigos ainda não lidos', () => {
    // Leu o de 15/12, mas não o de 12/12; saíram os de 20/12.
    expect(novidadesNaoLidas(lista, ['2026-12-15']).map(n => n.id)).toEqual(['2026-12-20-b', '2026-12-20', '2026-12-12'])
  })

  it('nada a mostrar quando todos foram lidos', () => {
    expect(novidadesNaoLidas(lista, lista.map(n => n.id))).toEqual([])
  })

  it('lido de um organizador não vale para outro: cada um tem a sua lista', () => {
    const ana = ['2026-12-12', '2026-12-15', '2026-12-20', '2026-12-20-b']
    const bruno: string[] = []
    expect(novidadesNaoLidas(lista, ana)).toEqual([])
    expect(novidadesNaoLidas(lista, bruno)).toHaveLength(4)
  })

  it('junta o lido no navegador com o da conta e diz o que falta subir', () => {
    expect(juntarLidas(['b', 'c'], ['a', 'b'])).toEqual({ lidas: ['a', 'b', 'c'], aEnviar: ['c'] })
    expect(juntarLidas([], ['a'])).toEqual({ lidas: ['a'], aEnviar: [] })
  })

  it('lê a lista guardada no navegador sem quebrar com valor estranho', () => {
    expect(lerLidas(null)).toEqual([])
    expect(lerLidas('["a", 2, "b"]')).toEqual(['a', 'b'])
    expect(lerLidas('{"a":1}')).toEqual([])
    expect(lerLidas('não é json')).toEqual([])
  })

  it('os avisos publicados têm id único no formato AAAA-MM-DD e itens preenchidos', () => {
    const ids = NOVIDADES.map(n => n.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const n of NOVIDADES) {
      expect(n.id).toMatch(/^\d{4}-\d{2}-\d{2}(-[a-z])?$/)
      expect(n.itens.length).toBeGreaterThan(0)
      for (const item of n.itens) expect(item.titulo.trim() && item.texto.trim()).toBeTruthy()
    }
    // Do mais recente para o mais antigo, como diz o arquivo.
    expect(ordenarNovidades(NOVIDADES).map(n => n.id)).toEqual(ids)
  })
})
