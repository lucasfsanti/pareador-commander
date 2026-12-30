import { describe, expect, it } from 'vitest'
import { commandersArePublic, contentHash, publicLinkRedirect, publicTournament, toCloudPayload } from '../app/domain/cloud'
import { seededRng } from '@countergamehouse/libs/evento/random'
import { addPlayer, advance, createTournament, currentRound, dropPlayer, reportResult } from '../app/domain/tournament'
import type { Tournament } from '../app/domain/types'

function finishedTournament(): Tournament {
  const rng = seededRng(3)
  const t = createTournament({ name: 'Liga de Dezembro', date: '2026-12-04', swissRounds: 2, topCut: 4 })
  for (let i = 1; i <= 9; i++) {
    addPlayer(t, {
      name: `Jogador ${i}`,
      email: i % 3 ? ` P${i}@Exemplo.com ` : undefined,
      externalId: i === 9 ? 'eventlink:9' : undefined,
      commander: `Comandante ${i}`,
      decklist: `1 Comandante ${i}\n\n99 Island`,
    }, rng)
  }
  for (let r = 0; r < 2; r++) {
    const round = advance(t, rng)!
    for (const pod of round.pods) reportResult(t, round.number, pod.table, { kind: 'win', winnerId: pod.playerIds[0]! })
    if (r === 0) dropPlayer(t, t.players[8]!.id)
  }
  advance(t, rng)
  const final = currentRound(t)!
  reportResult(t, final.number, 1, { kind: 'draw', drawIds: final.pods[0]!.playerIds.slice(0, 2) })
  advance(t, rng)
  return t
}

describe('envio para o histórico (Supabase)', () => {
  it('documento público não leva e-mail nem id externo', () => {
    const t = finishedTournament()
    const pub = publicTournament(t)
    expect(JSON.stringify(pub)).not.toMatch(/@exemplo\.com|eventlink:9/i)
    expect(pub.players.map(p => p.name)).toEqual(t.players.map(p => p.name))
    expect(pub.players[0]!.decklist).toContain('Island')
    // O original continua intacto.
    expect(t.players[0]!.email).toBe('P1@Exemplo.com')
  })

  it('listas só vão para o público com o torneio encerrado', () => {
    const t = createTournament({ name: 'Liga', date: '2026-12-04' })
    addPlayer(t, { name: 'Ana', email: 'ana@x.com', decklist: '1 Kinnan\n\n99 Island', playerId: 'conta-ana' }, seededRng(1))
    const open = toCloudPayload(t)
    expect(JSON.stringify(open.tournament.data)).not.toContain('Island')
    expect(open.entries[0]).toMatchObject({ decklist: null, player_id: 'conta-ana' })
    expect(open.doc.players[0]!.decklist).toContain('Island')

    const done = finishedTournament()
    const closed = toCloudPayload(done)
    expect(closed.tournament.data.players[0]!.decklist).toContain('Island')
    expect(closed.entries[0]!.decklist).toContain('Island')
    expect(closed.entries[0]!.player_id).toBeNull()
  })

  it('o link do deck segue a lista: secreto até o fim do torneio', () => {
    const t = createTournament({ name: 'Liga', date: '2026-12-04' })
    addPlayer(t, { name: 'Ana', deckUrl: 'https://moxfield.com/decks/abc' }, seededRng(1))
    const open = toCloudPayload(t)
    expect(JSON.stringify(open.tournament.data)).not.toContain('moxfield')
    expect(open.entries[0]!.deck_url).toBeNull()
    expect(open.doc.players[0]!.deckUrl).toBe('https://moxfield.com/decks/abc')

    t.status = 'finished'
    const closed = toCloudPayload(t)
    expect(closed.tournament.data.players[0]!.deckUrl).toBe('https://moxfield.com/decks/abc')
    expect(closed.entries[0]!.deck_url).toBe('https://moxfield.com/decks/abc')
  })

  it('comandantes ficam secretos até o sorteio da 1ª rodada', () => {
    const rng = seededRng(2)
    const t = createTournament({ name: 'Liga', date: '2026-12-04', swissRounds: 1 })
    for (const name of ['Ana', 'Bia', 'Caio', 'Duda'])
      addPlayer(t, { name, commander: `Comandante de ${name}`, decklist: `1 Comandante de ${name}\n\n99 Island` }, rng)
    t.artFocus = { 'comandante de ana': { fx: 0.3, fy: 0.4 } }
    expect(commandersArePublic(t)).toBe(false)

    const open = toCloudPayload(t)
    expect(JSON.stringify(open.tournament.data)).not.toMatch(/Comandante de/i)
    expect(open.tournament.data.artFocus).toBeUndefined()
    expect(open.entries.map(e => e.commander)).toEqual([null, null, null, null])
    // O documento do organizador continua completo.
    expect(open.doc.players[0]!.commander).toBe('Comandante de Ana')
    expect(open.doc.artFocus).toEqual(t.artFocus)

    advance(t, rng)
    expect(commandersArePublic(t)).toBe(true)
    const paired = toCloudPayload(t)
    expect(paired.tournament.data.players.map(p => p.commander)).toEqual(t.players.map(p => p.commander))
    expect(paired.tournament.data.artFocus).toEqual(t.artFocus)
    expect(paired.entries[0]!.commander).toBe('Comandante de Ana')
    // A lista continua secreta até o fim.
    expect(JSON.stringify(paired.tournament.data)).not.toContain('Island')
  })

  it('monta inscrições com classificação, top cut e campeão', () => {
    const t = finishedTournament()
    expect(t.status).toBe('finished')
    const payload = toCloudPayload(t)

    expect(payload.tournament).toMatchObject({
      id: t.id, name: 'Liga de Dezembro', date: '2026-12-04', status: 'finished', player_count: 9, champion_entry_id: t.championId,
    })
    expect(payload.doc).toBe(t)
    expect(payload.entries).toHaveLength(9)

    const champion = payload.entries.filter(e => e.champion)
    expect(champion.map(e => e.id)).toEqual([t.championId])
    expect(payload.entries.filter(e => e.top_cut_seed !== null).map(e => e.top_cut_seed).sort()).toEqual([1, 2, 3, 4])
    expect(payload.entries.map(e => e.rank).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])

    const first = payload.entries.find(e => e.id === t.players[0]!.id)!
    expect(first.email).toBe('p1@exemplo.com')
    expect(payload.entries.find(e => e.id === t.players[2]!.id)!.email).toBeNull()
    expect(payload.entries.find(e => e.id === t.players[8]!.id)).toMatchObject({ external_id: 'eventlink:9', dropped_after_round: 1 })
  })

  it('cada mesa vira uma partida com assentos e resultado por jogador', () => {
    const t = finishedTournament()
    const { matches } = toCloudPayload(t)
    const pods = t.rounds.flatMap(r => r.pods)
    expect(matches).toHaveLength(pods.length)

    const r1 = matches.find(m => m.round_number === 1 && m.table_number === 1)!
    expect(r1.stage).toBe('swiss')
    expect(r1.seats.map(s => s.seat)).toEqual(r1.seats.map((_, i) => i + 1))
    expect(r1.seats[0]!.outcome).toBe('win')
    expect(r1.seats.slice(1).every(s => s.outcome === 'loss')).toBe(true)

    const final = matches.find(m => m.stage === 'top' && m.label === 'Final')!
    expect(final.result?.kind).toBe('draw')
    expect(final.seats.filter(s => s.outcome === 'draw')).toHaveLength(2)

    // Mesas da mesma rodada não repetem número (chave da tabela `matches`).
    const keys = matches.map(m => `${m.round_number}:${m.table_number}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('mesa por colocação guarda a posição de cada um', () => {
    const t = createTournament({ scoring: { type: 'placement', win: 0, draw: 0, loss: 0, placement: [4, 3, 2, 1, 0], bye: 3 } })
    for (let i = 1; i <= 4; i++) addPlayer(t, { name: `J${i}` }, seededRng(i))
    const round = advance(t, seededRng(1))!
    const order = [...round.pods[0]!.playerIds].reverse()
    reportResult(t, 1, 1, { kind: 'ranking', order })
    const seats = toCloudPayload(t).matches[0]!.seats
    for (const s of seats) expect(s.placement).toBe(order.indexOf(s.entry_id) + 1)
    expect(seats.find(s => s.placement === 1)!.outcome).toBe('win')
  })

  it('a impressão digital muda quando o torneio muda', () => {
    const t = finishedTournament()
    const before = contentHash(t)
    expect(contentHash(JSON.parse(JSON.stringify(t)))).toBe(before)
    t.players[0]!.commander = 'Outro'
    expect(contentHash(t)).not.toBe(before)
  })
})

describe('link público do torneio', () => {
  it('com o site, ninguém é redirecionado: o organizador pode se inscrever como jogador', () => {
    expect(publicLinkRedirect('abc', { cloudEnabled: true, localIds: ['abc'] })).toBeUndefined()
    expect(publicLinkRedirect('abc', { cloudEnabled: true, localIds: [] })).toBeUndefined()
  })

  it('sem o site, o torneio deste navegador abre na página de organizador', () => {
    expect(publicLinkRedirect('abc', { cloudEnabled: false, localIds: ['abc'] })).toBe('/torneio/abc')
    expect(publicLinkRedirect('abc', { cloudEnabled: false, localIds: ['xyz'] })).toBeUndefined()
  })
})
