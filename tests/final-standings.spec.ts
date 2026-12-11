import { describe, expect, it } from 'vitest'
import { toCloudPayload } from '../app/domain/cloud'
import { seededRng } from '../app/domain/random'
import { computeStandings, finalCutLine, finalistIds, finalStandings, finishGroups } from '../app/domain/standings'
import { addPlayer, advance, createTournament, currentRound, reportResult } from '../app/domain/tournament'
import type { Tournament } from '../app/domain/types'

/** Joga o torneio até o fim; no top cut, vence sempre o pior seed da mesa (o campeão não é o 1º do suíço). */
function play(n: number, settings = {}, untilFinished = true): Tournament {
  const rng = seededRng(21)
  const t = createTournament(settings)
  for (let i = 1; i <= n; i++) addPlayer(t, { name: `Jogador ${i}` }, rng)
  while (untilFinished ? t.status !== 'finished' : t.status !== 'top') {
    const round = advance(t, rng)
    if (!round) break
    for (const pod of currentRound(t)!.pods) {
      if (pod.bye) continue
      const winner = round.stage === 'top' ? pod.playerIds.at(-1)! : pod.playerIds[Math.floor(rng() * pod.playerIds.length)]!
      reportResult(t, round.number, pod.table, { kind: 'win', winnerId: winner })
    }
  }
  return t
}

describe('finalStandings', () => {
  it('top 4: campeão em 1º, depois os outros finalistas na ordem do suíço, depois os demais', () => {
    const t = play(12, { swissRounds: 3, topCut: 4 })
    const swiss = computeStandings(t)
    const final = finalStandings(t, swiss)
    expect(final[0]!.player.id).toBe(t.championId)
    expect(final[0]!.swissRank).not.toBe(1) // o pior seed da final venceu
    const rest = final.slice(1, 4)
    expect(rest.map(s => s.swissRank)).toEqual([...rest.map(s => s.swissRank!)].sort((a, b) => a - b))
    expect(final.slice(4).map(s => s.swissRank)).toEqual(swiss.slice(4).map(s => s.rank))
    expect(final.map(s => s.rank)).toEqual(final.map((_, i) => i + 1))
    expect(finalCutLine(t)).toBe(4)
    expect(finalistIds(t)).toHaveLength(3)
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
