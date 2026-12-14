import { describe, expect, it } from 'vitest'
import { ordenarNovidades } from '@countergamehouse/libs/evento/novidades'
import { NOVIDADES } from '../app/domain/novidades'

describe('avisos de novidades', () => {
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
