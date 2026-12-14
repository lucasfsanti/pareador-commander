import { describe, expect, it } from 'vitest'
import { liveTable, liveTopic } from '../app/domain/liveSync'

describe('aviso ao vivo', () => {
  it('um canal por torneio', () => {
    expect(liveTopic('abc')).toBe('torneio:abc')
  })

  it('aceita só as tabelas conhecidas (o canal é público)', () => {
    expect(liveTable({ table: 'registrations' })).toBe('registrations')
    expect(liveTable({ table: 'result_reports' })).toBe('result_reports')
    expect(liveTable({ table: 'tournaments' })).toBe('tournaments')
    expect(liveTable({ table: 'players' })).toBeUndefined()
    expect(liveTable({})).toBeUndefined()
    expect(liveTable(null)).toBeUndefined()
    expect(liveTable('tournaments')).toBeUndefined()
  })
})
