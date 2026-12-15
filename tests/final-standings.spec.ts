import { describe, expect, it } from 'vitest'
import { toCloudPayload } from '../app/domain/cloud'
import { seededRng } from '@countergamehouse/libs/evento/random'
import { computeStandings, finalCutLine, finalistIds, finalStandings, finishGroups, recordsBeforeRounds } from '../app/domain/standings'
import { addPlayer, advance, createTournament, currentRound, reportResult } from '../app/domain/tournament'
import type { Tournament } from '../app/domain/types'

/** Joga o torneio até o fim; no top cut, vence sempre o pior seed da mesa (o campeão não é o 1º do suíço). */
function play(n: number, settings = {}, untilFinished = true, placement = false): Tournament {
  const rng = seededRng(21)
  const t = createTournament(settings)
  for (let i = 1; i <= n; i++) addPlayer(t, { name: `Jogador ${i}` }, rng)
  while (untilFinished ? t.status !== 'finished' : t.status !== 'top') {
    const round = advance(t, rng)
    if (!round) break
    for (const pod of currentRound(t)!.pods) {
      if (pod.bye) continue
      const winner = round.stage === 'top' ? pod.playerIds.at(-1)! : pod.playerIds[Math.floor(rng() * pod.playerIds.length)]!
      reportResult(t, round.number, pod.table, placement && round.stage === 'swiss'
        ? { kind: 'ranking', order: [winner, ...pod.playerIds.filter(id => id !== winner)] }
        : { kind: 'win', winnerId: winner })
    }
  }
  return t
}

describe('finalStandings', () => {
  it('top 4: campeão em 1º, depois os outros finalistas, depois os demais', () => {
    const t = play(12, { swissRounds: 3, topCut: 4 })
    const swiss = computeStandings(t)
    const final = finalStandings(t, swiss)
    expect(final[0]!.player.id).toBe(t.championId)
    expect(final[0]!.swissRank).not.toBe(1) // o pior seed da final venceu
    // Finalistas que perderam não somam pontos: ficam na ordem do suíço.
    const rest = final.slice(1, 4)
    expect(rest.map(s => s.swissRank)).toEqual([...rest.map(s => s.swissRank!)].sort((a, b) => a - b))
    expect(final.slice(4).map(s => s.swissRank)).toEqual(swiss.slice(4).map(s => s.rank))
    expect(final.map(s => s.rank)).toEqual(final.map((_, i) => i + 1))
    expect(finalCutLine(t)).toBe(4)
    expect(finalistIds(t)).toHaveLength(3)
  })

  it('pontos e retrospecto somam o top cut; OW% continua o do suíço', () => {
    const t = play(12, { swissRounds: 3, topCut: 4 })
    const swiss = new Map(computeStandings(t).map(s => [s.player.id, s]))
    const final = finalStandings(t)
    const champ = final[0]!
    const before = swiss.get(champ.player.id)!
    expect(champ.points).toBe(before.points + t.settings.scoring.win)
    expect(champ.wins).toBe(before.wins + 1)
    expect(champ.opponentWinRate).toBe(before.opponentWinRate)
    for (const s of final.slice(1, 4)) {
      expect(s.points).toBe(swiss.get(s.player.id)!.points + t.settings.scoring.loss)
      expect(s.losses).toBe(swiss.get(s.player.id)!.losses + 1)
    }
    for (const s of final.slice(4)) expect(s.points).toBe(swiss.get(s.player.id)!.points)
  })

  it('top 10: quem venceu a semifinal soma a vitória e é ordenado pelos pontos dentro da final', () => {
    const t = play(16, { swissRounds: 3, topCut: 10 })
    const swiss = new Map(computeStandings(t).map(s => [s.player.id, s]))
    const final = finalStandings(t)
    const semis = t.rounds.find(r => r.label === 'Semifinal')!
    for (const pod of semis.pods) {
      const winner = pod.result!.kind === 'win' ? pod.result!.winnerId : ''
      const row = final.find(s => s.player.id === winner)!
      const champBonus = winner === t.championId ? t.settings.scoring.win : 0
      expect(row.points).toBe(swiss.get(winner)!.points + t.settings.scoring.win + champBonus)
    }
    const finalists = final.slice(1, 4)
    expect(finalists.map(s => s.points)).toEqual([...finalists.map(s => s.points)].sort((a, b) => b - a))
  })

  it('pontuação por colocação: vitória no top cut vale os pontos de 1º lugar', () => {
    const t = play(12, { swissRounds: 2, topCut: 4, scoring: { type: 'placement', win: 5, draw: 1, loss: 0, bye: 4, placement: [4, 3, 2, 1] } }, true, true)
    const swiss = new Map(computeStandings(t).map(s => [s.player.id, s]))
    const champ = finalStandings(t)[0]!
    expect(champ.points).toBe(swiss.get(champ.player.id)!.points + 4)
  })

  it('top 10: final (com os seeds 1 e 2) antes dos semifinalistas eliminados', () => {
    const t = play(16, { swissRounds: 3, topCut: 10 })
    const groups = finishGroups(t)
    const final = finalStandings(t)
    expect(final.map(s => groups.get(s.player.id) ?? 3)).toEqual([0, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3])
    expect(finalCutLine(t)).toBe(10)
  })

  it('sem top cut ou em andamento: igual ao suíço', () => {
    const noTop = play(8, { swissRounds: 2, topCut: 0 })
    expect(finalStandings(noTop).map(s => s.player.id)).toEqual(computeStandings(noTop).map(s => s.player.id))
    expect(finalCutLine(noTop)).toBeUndefined()
    const inTop = play(12, { swissRounds: 3, topCut: 4 }, false)
    expect(inTop.status).toBe('top')
    expect(finalStandings(inTop).map(s => s.player.id)).toEqual(computeStandings(inTop).map(s => s.player.id))
    expect(finalCutLine(inTop)).toBeUndefined()
  })

  it('o histórico online grava a posição final', () => {
    const t = play(12, { swissRounds: 3, topCut: 4 })
    const entries = toCloudPayload(t).entries
    expect(entries.find(e => e.champion)!.rank).toBe(1)
    expect(entries.filter(e => e.top_cut_seed !== null).map(e => e.rank).sort((a, b) => a - b)).toEqual([1, 2, 3, 4])
  })
})

describe('recordsBeforeRounds', () => {
  it('cada rodada mostra o retrospecto do suíço das rodadas anteriores', () => {
    const t = play(12, { swissRounds: 3, topCut: 4 })
    const records = recordsBeforeRounds(t)
    expect([...records.keys()]).toEqual(t.rounds.map(r => r.number))
    // Na 1ª rodada ninguém jogou ainda.
    for (const s of records.get(t.rounds[0]!.number)!.values()) expect(s.matches).toBe(0)
    // Antes da 2ª: só a 1ª rodada conta.
    const after1 = computeStandings({ ...t, rounds: t.rounds.slice(0, 1) })
    for (const s of after1) {
      const r = records.get(t.rounds[1]!.number)!.get(s.player.id)!
      expect([r.points, r.wins, r.draws, r.losses]).toEqual([s.points, s.wins, s.draws, s.losses])
      expect(r.matches).toBe(1)
    }
    // No top cut vale o suíço inteiro, sem somar o próprio top cut.
    const top = t.rounds.find(r => r.stage === 'top')!
    const swiss = new Map(computeStandings(t).map(s => [s.player.id, s]))
    for (const [id, r] of records.get(top.number)!) expect(r.points).toBe(swiss.get(id)!.points)
  })
})
