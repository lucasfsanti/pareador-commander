import { describe, expect, it } from 'vitest'
import { ligaImportJson, ligaImportPayload } from '../app/domain/exporters'
import { seededRng } from '@countergamehouse/libs/evento/random'
import { finalStandings } from '../app/domain/standings'
import { addPlayer, advance, createTournament, currentRound, dropPlayer, reportResult } from '../app/domain/tournament'
import type { Tournament } from '../app/domain/types'

function play(n: number, settings = {}, placement = false): Tournament {
  const rng = seededRng(7)
  const t = createTournament({ name: '  Commander   de Sexta ', date: '2026-12-11', ...settings })
  for (let i = 1; i <= n; i++) addPlayer(t, { name: `Jogador ${i}` }, rng)
  while (t.status !== 'finished') {
    const round = advance(t, rng)
    if (!round) break
    for (const pod of currentRound(t)!.pods) {
      if (pod.bye) continue
      const winner = pod.playerIds[Math.floor(rng() * pod.playerIds.length)]!
      reportResult(t, round.number, pod.table, placement && round.stage === 'swiss'
        ? { kind: 'ranking', order: [winner, ...pod.playerIds.filter(id => id !== winner)] }
        : { kind: 'win', winnerId: winner })
    }
  }
  return t
}

describe('ligaImportPayload (formato da extensão Counter Liga)', () => {
  it('monta o pacote comum com a classificação final', () => {
    const t = play(12, { swissRounds: 3, topCut: 4 })
    const out = ligaImportPayload(t)
    expect(out.source).toBe('emp')
    expect(out.event).toEqual({
      id: t.id, title: 'Commander de Sexta', date: '2026-12-11',
      round: t.rounds.length, rounds: t.rounds.length, finished: true,
    })
    const final = finalStandings(t)
    expect(out.players).toHaveLength(12)
    out.players.forEach((p, i) => {
      const s = final[i]!
      expect(p).toEqual({ name: s.player.name, w: s.wins + s.byes, d: s.draws, l: s.losses, pts: s.points, rank: i + 1 })
      expect(Object.keys(p)).toEqual(['name', 'w', 'd', 'l', 'pts', 'rank'])
    })
    // campeão em 1º, com a vitória da final somada
    expect(out.players[0]!.name).toBe(t.players.find(p => p.id === t.championId)!.name)
  })

  it('cada mesa jogada vira exatamente uma vitória, empate ou derrota', () => {
    const t = play(10, { swissRounds: 3, pairing: { method: 'swiss', incompletePods: 'byes', seating: 'random', avoidRematches: true } })
    const games = new Map<string, number>()
    for (const pod of t.rounds.flatMap(r => r.pods)) for (const id of pod.playerIds) games.set(id, (games.get(id) ?? 0) + 1)
    const byName = new Map(t.players.map(p => [p.name, p.id]))
    for (const p of ligaImportPayload(t).players) expect(p.w + p.d + p.l).toBe(games.get(byName.get(p.name)!) ?? 0)
  })

  it('pontuação por colocação: 1º lugar é vitória, o resto derrota', () => {
    const t = play(8, { swissRounds: 2, scoring: { type: 'placement', win: 5, draw: 1, loss: 0, bye: 3, placement: [4, 3, 2, 1] } }, true)
    const out = ligaImportPayload(t)
    expect(out.players.every(p => p.d === 0)).toBe(true)
    expect(out.players.reduce((s, p) => s + p.w, 0)).toBe(t.rounds.flatMap(r => r.pods).length)
  })

  it('inclui quem saiu do torneio e aceita a origem eventlink', () => {
    const rng = seededRng(3)
    const t = createTournament({ swissRounds: 2 })
    for (let i = 1; i <= 8; i++) addPlayer(t, { name: `J${i}` }, rng)
    advance(t, rng)
    for (const pod of currentRound(t)!.pods) reportResult(t, 1, pod.table, { kind: 'win', winnerId: pod.playerIds[0]! })
    dropPlayer(t, t.players[7]!.id)
    while (t.status !== 'finished') {
      const r = advance(t, rng)
      if (!r) break
      for (const pod of currentRound(t)!.pods) if (!pod.bye) reportResult(t, r.number, pod.table, { kind: 'win', winnerId: pod.playerIds[0]! })
    }
    const out = ligaImportPayload(t, 'eventlink')
    expect(out.source).toBe('eventlink')
    expect(out.players.find(p => p.name === 'J8')!.w + out.players.find(p => p.name === 'J8')!.l).toBe(1)
  })

  it('recusa torneio em andamento', () => {
    const t = createTournament()
    expect(() => ligaImportPayload(t)).toThrow(/encerrado/)
  })

  it('ligaImportJson é o JSON do pacote (o que se cola na liga)', () => {
    const t = play(8, { swissRounds: 2 })
    const text = ligaImportJson(t)
    expect(text.startsWith('{')).toBe(true)
    expect(JSON.parse(text)).toEqual(ligaImportPayload(t))
  })
})
