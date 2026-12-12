import { describe, expect, it } from 'vitest'
import { NOVIDADES, type Novidade, novidadesNaoVistas, ultimaNovidade } from '../app/domain/novidades'

const aviso = (id: string): Novidade => ({ id, titulo: id, itens: [{ titulo: 'Item', texto: 'texto' }] })
const lista = [aviso('2026-12-12'), aviso('2026-12-20'), aviso('2026-12-15'), aviso('2026-12-20-b')]

describe('avisos de novidades', () => {
  it('primeira visita: só o aviso mais recente', () => {
    expect(novidadesNaoVistas(lista, null).map(n => n.id)).toEqual(['2026-12-20-b'])
    expect(novidadesNaoVistas(lista, '').map(n => n.id)).toEqual(['2026-12-20-b'])
  })

  it('mostra só os avisos depois do último visto, do mais recente para o mais antigo', () => {
    expect(novidadesNaoVistas(lista, '2026-12-15').map(n => n.id)).toEqual(['2026-12-20-b', '2026-12-20'])
    expect(novidadesNaoVistas(lista, '2026-12-20').map(n => n.id)).toEqual(['2026-12-20-b'])
  })

  it('nada a mostrar quando o mais recente já foi visto', () => {
    expect(novidadesNaoVistas(lista, '2026-12-20-b')).toEqual([])
  })

  it('quem ficou muito tempo sem abrir vê só os mais recentes', () => {
    expect(novidadesNaoVistas(lista, '2026-01-01', 2).map(n => n.id)).toEqual(['2026-12-20-b', '2026-12-20'])
  })

  it('o id guardado é o do aviso mais recente', () => {
    expect(ultimaNovidade(lista)).toBe('2026-12-20-b')
    expect(ultimaNovidade([])).toBeUndefined()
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
    expect(ids).toEqual([...ids].sort().reverse())
  })
})
