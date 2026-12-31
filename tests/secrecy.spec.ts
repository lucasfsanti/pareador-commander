import { describe, expect, it } from 'vitest'
import { seededRng } from '@countergamehouse/libs/evento/random'
import { commandersArePublic, isOwnEntry, organizerSeesDeck, showsCommander, withVisibleCommander } from '../app/domain/secrecy'
import { addPlayer, advance, createTournament } from '../app/domain/tournament'

function tournament(method: 'swiss' | 'playoffs' = 'swiss') {
  const rng = seededRng(4)
  const t = createTournament({ name: 'Liga', date: '2026-12-30', swissRounds: 2, pairing: { method, incompletePods: 'threes', seating: 'balanced', avoidRematches: true } })
  const names = ['Ana', 'Bia', 'Caio', 'Duda', 'Edu', 'Fábio', 'Gabi', 'Hugo']
  names.forEach((name, i) => addPlayer(t, { name, commander: `Comandante ${i}`, decklist: `1 Comandante ${i}\n\n99 Island`, playerId: `conta-${name}` }, rng))
  return { t, rng }
}

describe('comandantes secretos até o sorteio da 1ª rodada', () => {
  it('nas inscrições, cada um vê só o próprio comandante, inclusive o organizador', () => {
    const { t } = tournament()
    const [ana, bia] = t.players
    expect(commandersArePublic(t)).toBe(false)
    expect(isOwnEntry(ana!, 'conta-Ana')).toBe(true)
    expect(isOwnEntry(ana!, undefined)).toBe(false)
    expect(showsCommander(t, ana!, 'conta-Ana')).toBe(true)
    expect(showsCommander(t, bia!, 'conta-Ana')).toBe(false)
    // Organizador sem inscrição (ou sem conta): não vê nenhum.
    expect(t.players.some(p => showsCommander(t, p, undefined))).toBe(false)
    expect(withVisibleCommander(t, bia!, 'conta-Ana').commander).toBeUndefined()
    expect(withVisibleCommander(t, ana!, 'conta-Ana').commander).toBe('Comandante 0')
    // O dado continua guardado: só a tela não mostra.
    expect(bia!.commander).toBe('Comandante 1')
  })

  it('a lista revela o comandante: o organizador só abre a própria antes do sorteio', () => {
    const { t, rng } = tournament()
    expect(organizerSeesDeck(t, t.players[0]!, 'conta-Ana')).toBe(true)
    expect(organizerSeesDeck(t, t.players[1]!, 'conta-Ana')).toBe(false)
    advance(t, rng)
    expect(commandersArePublic(t)).toBe(true)
    expect(t.players.every(p => showsCommander(t, p, undefined))).toBe(true)
    expect(organizerSeesDeck(t, t.players[1]!, undefined)).toBe(true)
    expect(withVisibleCommander(t, t.players[1]!, undefined).commander).toBe('Comandante 1')
  })

  it('no Playoffs, a lista continua secreta para o organizador até o fim, mas o comandante aparece no sorteio', () => {
    const { t, rng } = tournament('playoffs')
    expect(organizerSeesDeck(t, t.players[0]!, 'conta-Ana')).toBe(false)
    advance(t, rng)
    expect(showsCommander(t, t.players[1]!, undefined)).toBe(true)
    expect(organizerSeesDeck(t, t.players[1]!, undefined)).toBe(false)
  })
})
