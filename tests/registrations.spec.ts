import { describe, expect, it } from 'vitest'
import { seededRng } from '@countergamehouse/libs/evento/random'
import { applyRegistrations, type OnlineRegistration } from '../app/domain/registrations'
import { addPlayer, advance, createTournament, currentRound, reportResult } from '../app/domain/tournament'

const reg = (n: number, extra: Partial<OnlineRegistration> = {}): OnlineRegistration => ({
  playerId: `conta-${n}`,
  name: `Jogador ${n}`,
  email: `j${n}@x.com`,
  commander: `Comandante ${n}`,
  decklist: `1 Comandante ${n}\n\n99 Island`,
  updatedAt: '2026-12-01T10:00:00Z',
  ...extra,
})

describe('inscrições online', () => {
  it('adiciona os inscritos com nome e e-mail do cadastro e é idempotente', () => {
    const t = createTournament()
    const regs = [reg(1), reg(2)]
    const first = applyRegistrations(t, regs, seededRng(1))
    expect(first.added.map(p => p.name)).toEqual(['Jogador 1', 'Jogador 2'])
    expect(t.players[0]).toMatchObject({ source: 'online', playerId: 'conta-1', email: 'j1@x.com', commander: 'Comandante 1' })

    const again = applyRegistrations(t, regs, seededRng(1))
    expect(again).toEqual({ added: [], updated: [], removed: [], skipped: [] })
    expect(t.players).toHaveLength(2)
  })

  it('liga ao inscrito manual de mesmo e-mail em vez de duplicar', () => {
    const t = createTournament()
    addPlayer(t, { name: 'J. Um', email: 'J1@x.com ' })
    const changes = applyRegistrations(t, [reg(1)])
    expect(changes.added).toHaveLength(0)
    expect(changes.updated).toHaveLength(1)
    expect(t.players).toHaveLength(1)
    expect(t.players[0]).toMatchObject({ name: 'Jogador 1', playerId: 'conta-1', source: 'manual', decklist: reg(1).decklist })
  })

  it('organizador inscrito pela página de organizador fica ligado à conta e a sincronização não o tira', () => {
    const t = createTournament()
    addPlayer(t, { name: 'Organizador', email: 'org@x.com', source: 'manual', playerId: 'conta-org' })
    // Sem inscrição online dele: continua inscrito.
    expect(applyRegistrations(t, [reg(1)]).removed).toHaveLength(0)
    expect(t.players.map(p => p.playerId)).toEqual(['conta-org', 'conta-1'])
    // Inscrito de novo pelo link público: mesma inscrição, não duplica.
    const again = applyRegistrations(t, [reg(1), reg(9, { playerId: 'conta-org', name: 'Organizador', email: 'org@x.com' })])
    expect(again.added).toHaveLength(0)
    expect(t.players).toHaveLength(2)
    // Não dá para inscrever a mesma conta duas vezes pela página de organizador.
    expect(addPlayer(t, { name: 'Outro nome', playerId: 'conta-org' })).toBeNull()
  })

  it('nome vem sempre do cadastro; lista só muda quando o jogador muda a inscrição', () => {
    const t = createTournament()
    applyRegistrations(t, [reg(1)])
    // Organizador corrige a lista à mão.
    t.players[0]!.decklist = 'corrigida'
    applyRegistrations(t, [reg(1, { name: 'Novo Nome' })])
    expect(t.players[0]).toMatchObject({ name: 'Novo Nome', decklist: 'corrigida' })
    // O jogador atualiza a inscrição: vale a nova lista.
    applyRegistrations(t, [reg(1, { name: 'Novo Nome', decklist: 'nova', commander: undefined, updatedAt: '2026-12-01T11:00:00Z' })])
    expect(t.players[0]!.decklist).toBe('nova')
    expect(t.players[0]!.commander).toBeUndefined()
  })

  it('traz o link do deck da inscrição e o atualiza quando o jogador muda a inscrição', () => {
    const t = createTournament()
    applyRegistrations(t, [reg(1, { deckUrl: 'https://moxfield.com/decks/a' })])
    expect(t.players[0]!.deckUrl).toBe('https://moxfield.com/decks/a')
    applyRegistrations(t, [reg(1, { deckUrl: undefined, updatedAt: '2026-12-01T11:00:00Z' })])
    expect(t.players[0]!.deckUrl).toBeUndefined()
  })

  it('quem cancelou sai enquanto as inscrições estão abertas; depois, não', () => {
    const t = createTournament()
    addPlayer(t, { name: 'Manual' })
    applyRegistrations(t, [reg(1), reg(2), reg(3), reg(4)])
    const removed = applyRegistrations(t, [reg(1), reg(2), reg(3)]).removed
    expect(removed.map(p => p.name)).toEqual(['Jogador 4'])
    expect(t.players.map(p => p.name)).toEqual(['Manual', 'Jogador 1', 'Jogador 2', 'Jogador 3'])

    advance(t, seededRng(2))
    expect(t.status).toBe('swiss')
    expect(applyRegistrations(t, []).removed).toHaveLength(0)
    expect(t.players).toHaveLength(4)
  })

  it('inscrição atrasada entra no suíço, mas não no top cut', () => {
    const t = createTournament({ swissRounds: 1, topCut: 4 })
    applyRegistrations(t, [1, 2, 3, 4, 5].map(n => reg(n)))
    advance(t, seededRng(3))
    expect(applyRegistrations(t, [reg(6)]).added).toHaveLength(1)
    const round = currentRound(t)!
    for (const pod of round.pods) reportResult(t, round.number, pod.table, pod.bye ? { kind: 'bye' } : { kind: 'win', winnerId: pod.playerIds[0]! })
    advance(t, seededRng(3))
    expect(t.status).toBe('top')
    expect(applyRegistrations(t, [reg(7)]).skipped).toHaveLength(1)
  })
})
