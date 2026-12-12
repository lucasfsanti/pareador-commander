import { describe, expect, it } from 'vitest'
import { eventCardLinks, eventRowFromLocal, mergeEventRows, type EventRow } from '../app/domain/eventList'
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

  it('mescla vários do site com vários deste navegador, em ordem de data decrescente', () => {
    const online = [
      row('s1', '2026-12-15', '2026-12-01T10:00:00Z'),
      row('s2', '2026-12-08', '2026-11-20T10:00:00Z'),
      row('s3', '2026-11-28', '2026-11-01T10:00:00Z'),
      row('s4', '2026-12-08', '2026-11-25T10:00:00Z'),
      row('s5', '2026-10-30', '2026-10-01T10:00:00Z'),
      row('s6', null, '2026-09-01T10:00:00Z'),
    ]
    const offline = [
      { name: 'o1', date: '2026-12-20', createdAt: '2026-12-02T10:00:00Z' },
      { name: 'o2', date: '2026-12-08', createdAt: '2026-12-03T10:00:00Z' },
      { name: 'o3', date: '2026-11-01', createdAt: '2026-10-20T10:00:00Z' },
      { name: 'o4', date: '2026-12-01', createdAt: '2026-11-15T10:00:00Z' },
      { name: 'o5', date: '', createdAt: '2026-12-04T10:00:00Z' },
    ].map(({ name, date, createdAt }) => ({ ...createTournament({ name, date }), id: name, createdAt }))
    const rows = mergeEventRows(online, offline, id => id.startsWith('o'))
    expect(rows.map(r => r.id)).toEqual(['o1', 's1', 'o2', 's4', 's2', 'o4', 's3', 'o3', 's5', 'o5', 's6'])
    // Datas sempre em ordem decrescente (sem data no fim).
    const dates = rows.map(r => r.date).filter(Boolean) as string[]
    expect(dates).toEqual([...dates].sort().reverse())
  })
})

describe('cartão do torneio em Eventos', () => {
  it('todo mundo abre a página pública; só o organizador tem "Gerenciar"', () => {
    expect(eventCardLinks('a', { onSite: true, organizer: false })).toEqual({ open: '/eventos/a', manage: undefined })
    expect(eventCardLinks('a', { onSite: true, organizer: true })).toEqual({ open: '/eventos/a', manage: '/torneio/a' })
  })

  it('torneio só deste navegador (sem página pública) abre a página de organizador', () => {
    expect(eventCardLinks('a', { onSite: false, organizer: true })).toEqual({ open: '/torneio/a' })
  })
})
