import { describe, expect, it } from 'vitest'
import { eventRowFromLocal, mergeEventRows, type EventRow } from '../app/domain/eventList'
import { createTournament } from '../app/domain/tournament'

function row(id: string, date: string | null, createdAt = '2026-01-01T00:00:00Z'): EventRow {
  return { id, name: `Site ${id}`, date, status: 'finished', player_count: 8, tags: null, created_at: createdAt, tournament_entries: [] }
}

describe('lista de eventos (site + este navegador)', () => {
  it('inclui os torneios ainda não enviados e mantém a ordem por data', () => {
    const local = createTournament({ name: 'Criado offline', date: '2026-12-10' })
    const rows = mergeEventRows([row('a', '2026-12-12'), row('b', '2026-11-01'), row('c', null)], [local], () => true)
    expect(rows.map(r => r.id)).toEqual(['a', local.id, 'b', 'c'])
    expect(rows[1]!.name).toBe('Criado offline')
    expect(rows[1]!.status).toBe('registration')
  })

  it('usa a cópia local só quando ela tem mudanças a enviar', () => {
    const local = createTournament({ name: 'Nome novo', date: '2026-12-12' })
    const cloud = [{ ...row(local.id, '2026-12-12'), name: 'Nome antigo' }]
    expect(mergeEventRows(cloud, [local], () => false)[0]!.name).toBe('Nome antigo')
    expect(mergeEventRows(cloud, [local], () => true)[0]!.name).toBe('Nome novo')
  })

  it('mesma data: o criado por último vem primeiro', () => {
    const rows = mergeEventRows([row('velho', '2026-12-01', '2026-11-01T00:00:00Z'), row('novo', '2026-12-01', '2026-11-20T00:00:00Z')], [], () => false)
    expect(rows.map(r => r.id)).toEqual(['novo', 'velho'])
  })

  it('linha local leva o campeão e as tags', () => {
    const t = createTournament({ name: 'Liga', date: '2026-12-01', tags: ['Liga'] })
    t.players.push({ id: 'p1', name: 'Ana', commander: 'Kinnan, Bonder Prodigy' } as (typeof t.players)[number])
    t.championId = 'p1'
    const r = eventRowFromLocal(t)
    expect(r.tags).toEqual(['Liga'])
    expect(r.tournament_entries).toEqual([{ name: 'Ana', commander: 'Kinnan, Bonder Prodigy' }])
    expect(r.player_count).toBe(1)
  })
})
