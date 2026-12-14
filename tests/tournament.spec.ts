import { describe, expect, it } from 'vitest'
import { seededRng } from '@countergamehouse/libs/evento/random'
import { DEFAULT_SETTINGS } from '../app/domain/settings'
import { computeStandings } from '../app/domain/standings'
import { buildFirstTopRound, buildNextTopRound, effectiveTopCut } from '../app/domain/topcut'
import {
  addPlayer, advance, createTournament, currentRound, dropPlayer, nextStep, reportResult, undoCurrentRound,
} from '../app/domain/tournament'
import type { Tournament } from '../app/domain/types'

function withPlayers(n: number, settings = {}): Tournament {
  const t = createTournament(settings)
  const rng = seededRng(42)
  for (let i = 1; i <= n; i++) addPlayer(t, { name: `Jogador ${i}`, email: `p${i}@exemplo.com` }, rng)
  return t
}

function playRound(t: Tournament, rng: () => number) {
  const round = currentRound(t)!
  for (const pod of round.pods) {
    if (rng() < 0.2) reportResult(t, round.number, pod.table, { kind: 'draw', drawIds: pod.playerIds.slice(0, 2) })
    else reportResult(t, round.number, pod.table, { kind: 'win', winnerId: pod.playerIds[Math.floor(rng() * pod.playerIds.length)]! })
  }
}

describe('inscrição', () => {
  it('ignora duplicatas por e-mail e por id externo', () => {
    const t = createTournament()
    expect(addPlayer(t, { name: 'Ana', email: 'ana@x.com' })).not.toBeNull()
    expect(addPlayer(t, { name: 'Ana S.', email: 'ANA@x.com ' })).toBeNull()
    expect(addPlayer(t, { name: 'Bia', externalId: 'eventlink:1' })).not.toBeNull()
    expect(addPlayer(t, { name: 'Beatriz', externalId: 'eventlink:1' })).toBeNull()
    expect(t.players).toHaveLength(2)
  })
})

describe('torneio completo', () => {
  it('13 jogadores, 4 rodadas + top 10 até ter campeão', () => {
    const rng = seededRng(7)
    const t = withPlayers(13, { swissRounds: 4, topCut: 10 })
    for (let r = 1; r <= 4; r++) {
      expect(nextStep(t)).toEqual({ kind: 'swiss', number: r })
      const round = advance(t, rng)!
      expect(round.pods.map(p => p.playerIds.length)).toEqual([4, 3, 3, 3])
      playRound(t, rng)
    }
    expect(nextStep(t).kind).toBe('top-start')
    const semis = advance(t, rng)!
    expect(semis.label).toBe('Semifinal')
    expect(semis.pods).toHaveLength(2)
    playRound(t, rng)
    const final = advance(t, rng)!
    expect(final.label).toBe('Final')
    expect(final.pods[0]!.playerIds).toHaveLength(4)
    expect(final.pods[0]!.playerIds.slice(0, 2)).toEqual(t.topCutSeeds!.slice(0, 2))
    playRound(t, rng)
    expect(advance(t, rng)).toBeNull()
    expect(t.status).toBe('finished')
    expect(final.pods[0]!.playerIds).toContain(t.championId)
  })

  it('bloqueia a próxima rodada enquanto faltam resultados', () => {
    const t = withPlayers(8)
    advance(t, seededRng(1))
    expect(nextStep(t).kind).toBe('blocked')
    expect(() => advance(t)).toThrow(/Faltam resultados/)
  })

  it('jogador que dropou não é pareado', () => {
    const rng = seededRng(3)
    const t = withPlayers(9)
    advance(t, rng)
    playRound(t, rng)
    const dropped = t.players[0]!.id
    dropPlayer(t, dropped)
    const r2 = advance(t, rng)!
    expect(r2.pods.flatMap(p => p.playerIds)).not.toContain(dropped)
    expect(r2.pods.map(p => p.playerIds.length)).toEqual([4, 4])
  })

  it('desfaz pareamento sem resultados', () => {
    const t = withPlayers(8)
    advance(t, seededRng(1))
    undoCurrentRound(t)
    expect(t.rounds).toHaveLength(0)
    expect(t.status).toBe('registration')
  })

  it('valida resultado com jogador de fora da mesa', () => {
    const t = withPlayers(8)
    const round = advance(t, seededRng(1))!
    const outsider = round.pods[1]!.playerIds[0]!
    expect(() => reportResult(t, 1, 1, { kind: 'win', winnerId: outsider })).toThrow()
  })
})

describe('classificação', () => {
  it('pontua vitória/empate/derrota e desempata por OW%', () => {
    const t = withPlayers(8, { scoring: { ...DEFAULT_SETTINGS.scoring, win: 5, draw: 1, loss: 0 } })
    const ids = t.players.map(p => p.id)
    t.rounds.push({
      number: 1, stage: 'swiss', label: 'Rodada 1',
      pods: [
        { table: 1, playerIds: ids.slice(0, 4), result: { kind: 'win', winnerId: ids[0]! } },
        { table: 2, playerIds: ids.slice(4, 8), result: { kind: 'draw', drawIds: [ids[4]!, ids[5]!, ids[6]!] } },
      ],
    })
    const s = computeStandings(t)
    expect(s[0]!.player.id).toBe(ids[0])
    expect(s[0]!.points).toBe(5)
    const drawers = s.filter(r => r.draws === 1)
    expect(drawers).toHaveLength(3)
    expect(drawers.every(r => r.points === 1)).toBe(true)
    // Empatados com 1 ponto: os três têm o mesmo OW%; ids[7] perdeu (0 pts)
    expect(s.find(r => r.player.id === ids[7])!.losses).toBe(1)
  })
})

describe('top cut', () => {
  const seeds = Array.from({ length: 16 }, (_, i) => `s${i + 1}`)

  it('top 10: seeds 1 e 2 esperam na final', () => {
    const semis = buildFirstTopRound(10, seeds, 5)
    expect(semis.pods.map(p => p.playerIds)).toEqual([['s3', 's6', 's7', 's10'], ['s4', 's5', 's8', 's9']])
    semis.pods[0]!.result = { kind: 'win', winnerId: 's10' }
    semis.pods[1]!.result = { kind: 'draw', drawIds: ['s9', 's5'] }
    const final = buildNextTopRound(semis, seeds)!
    expect(final.pods[0]!.playerIds).toEqual(['s1', 's2', 's5', 's10'])
  })

  it('reduz o corte quando não há jogadores suficientes', () => {
    expect(effectiveTopCut(16, 12)).toBe(10)
    expect(effectiveTopCut(10, 9)).toBe(4)
    expect(effectiveTopCut(4, 3)).toBe(0)
  })
})
