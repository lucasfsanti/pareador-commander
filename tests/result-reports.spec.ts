import { describe, expect, it } from 'vitest'
import { seededRng } from '@countergamehouse/libs/evento/random'
import {
  applyPlayerReports, describeReporters, describeResult, joinNames, pendingTables, podReports, sameResult, validReport, type ResultReport,
} from '../app/domain/resultReports'
import { DEFAULT_SETTINGS, SCORING_PRESETS } from '../app/domain/settings'
import { addPlayer, advance, createTournament, currentRound, reportResult } from '../app/domain/tournament'
import type { Tournament } from '../app/domain/types'

const NAMES = ['Ana', 'Bia', 'Caio', 'Davi', 'Edu', 'Fê', 'Gabi', 'Hugo', 'Ivo']

function started(n = 8, settings = {}): Tournament {
  const t = createTournament(settings)
  const rng = seededRng(3)
  for (const name of NAMES.slice(0, n)) addPlayer(t, { name }, rng)
  advance(t, rng)
  return t
}

let clock = 0
function report(t: Tournament, table: number, by: number, result: ResultReport['result'], round = currentRound(t)!.number): ResultReport {
  const pod = currentRound(t)!.pods.find(p => p.table === table)!
  clock++
  return { round, table, entryId: pod.playerIds[by]!, result, updatedAt: `2026-12-12T10:00:${String(clock).padStart(2, '0')}Z` }
}

describe('resultados lançados pelos jogadores', () => {
  it('agrupa quem concordou e põe a versão mais apoiada primeiro', () => {
    const t = started()
    const round = currentRound(t)!
    const pod = round.pods[0]!
    const [a, b, c] = pod.playerIds
    const reports = [
      report(t, pod.table, 0, { kind: 'win', winnerId: c! }),
      report(t, pod.table, 1, { kind: 'draw', drawIds: [a!, b!] }),
      report(t, pod.table, 2, { kind: 'draw', drawIds: [b!, a!] }),
    ]
    const summary = podReports(t, round, pod, reports)
    expect(summary.divergent).toBe(true)
    expect(summary.groups.map(g => g.entryIds)).toEqual([[b, c], [a]])
    expect(summary.groups[0]!.result).toEqual({ kind: 'draw', drawIds: [a, b] })
    expect(summary.disagreesWithResult).toBe(false)
  })

  it('todos lançando o mesmo resultado não é divergência', () => {
    const t = started()
    const round = currentRound(t)!
    const pod = round.pods[1]!
    const winner = pod.playerIds[3]!
    const reports = [0, 1, 2, 3].map(i => report(t, pod.table, i, { kind: 'win', winnerId: winner }))
    const summary = podReports(t, round, pod, reports)
    expect(summary.divergent).toBe(false)
    expect(summary.groups).toHaveLength(1)
    expect(summary.groups[0]!.entryIds).toEqual(pod.playerIds)
  })

  it('descarta lançamentos de outra rodada, de outra mesa, de quem não senta na mesa e fora da regra', () => {
    const t = started()
    const round = currentRound(t)!
    const [pod1, pod2] = round.pods
    const outsider = pod2!.playerIds[0]!
    const ok = report(t, pod1!.table, 0, { kind: 'win', winnerId: pod1!.playerIds[1]! })
    expect(validReport(t, round, pod1!, ok)).toBe(true)
    expect(validReport(t, round, pod1!, { ...ok, round: round.number + 1 })).toBe(false)
    expect(validReport(t, round, pod1!, { ...ok, table: pod2!.table })).toBe(false)
    expect(validReport(t, round, pod1!, { ...ok, entryId: outsider })).toBe(false)
    expect(validReport(t, round, pod1!, { ...ok, result: { kind: 'win', winnerId: outsider } })).toBe(false)
    expect(validReport(t, round, pod1!, { ...ok, result: { kind: 'draw', drawIds: [pod1!.playerIds[0]!] } })).toBe(false)
    expect(validReport(t, round, pod1!, { ...ok, result: { kind: 'ranking', order: pod1!.playerIds } })).toBe(false)
    expect(validReport(t, round, pod1!, { ...ok, result: { kind: 'bye' } })).toBe(false)
  })

  it('no suíço por colocação, só vale a ordem da mesa inteira', () => {
    const t = started(8, { scoring: { ...DEFAULT_SETTINGS.scoring, ...SCORING_PRESETS.find(p => p.scoring.type === 'placement')!.scoring } })
    const round = currentRound(t)!
    const pod = round.pods[0]!
    const order = [...pod.playerIds].reverse()
    expect(validReport(t, round, pod, report(t, pod.table, 0, { kind: 'ranking', order }))).toBe(true)
    expect(validReport(t, round, pod, report(t, pod.table, 0, { kind: 'ranking', order: order.slice(0, 3) }))).toBe(false)
    expect(validReport(t, round, pod, report(t, pod.table, 0, { kind: 'win', winnerId: order[0]! }))).toBe(false)
    expect(describeResult(t, { kind: 'ranking', order: order.slice(0, 2) })).toMatch(/^1º .+ · 2º .+$/)
  })

  it('mesas pendentes: com lançamento e sem resultado do organizador', () => {
    const t = started()
    const round = currentRound(t)!
    const [pod1, pod2] = round.pods
    const reports = [
      report(t, pod1!.table, 0, { kind: 'win', winnerId: pod1!.playerIds[0]! }),
      report(t, pod2!.table, 0, { kind: 'win', winnerId: pod2!.playerIds[0]! }),
    ]
    expect(pendingTables(t, reports)).toEqual([pod1!.table, pod2!.table])

    // O organizador confirma a mesa 1: ela sai das pendentes.
    reportResult(t, round.number, pod1!.table, reports[0]!.result)
    expect(pendingTables(t, reports)).toEqual([pod2!.table])
    expect(podReports(t, round, pod1!, reports).disagreesWithResult).toBe(false)

    // O organizador lança outro resultado na mesa 2: o lançamento do jogador fica marcado como diferente.
    reportResult(t, round.number, pod2!.table, { kind: 'win', winnerId: pod2!.playerIds[1]! })
    expect(pendingTables(t, reports)).toEqual([])
    expect(podReports(t, round, pod2!, reports).disagreesWithResult).toBe(true)
  })

  it('compara empates em qualquer ordem e descreve quem lançou', () => {
    const t = started()
    const pod = currentRound(t)!.pods[0]!
    const [a, b, c] = pod.playerIds as [string, string, string]
    expect(sameResult({ kind: 'draw', drawIds: [a, b] }, { kind: 'draw', drawIds: [b, a] })).toBe(true)
    expect(sameResult({ kind: 'win', winnerId: a }, { kind: 'win', winnerId: b })).toBe(false)
    expect(sameResult({ kind: 'win', winnerId: a }, undefined)).toBe(false)
    const name = (id: string) => t.players.find(p => p.id === id)!.name
    expect(describeResult(t, { kind: 'win', winnerId: a })).toBe(`Vitória de ${name(a)}`)
    expect(describeResult(t, { kind: 'draw', drawIds: [a, b, c] })).toBe(`Empate: ${name(a)}, ${name(b)} e ${name(c)}`)
    expect(describeReporters(t, { result: { kind: 'win', winnerId: a }, entryIds: [a] })).toBe(`lançado por ${name(a)}`)
    expect(describeReporters(t, { result: { kind: 'win', winnerId: a }, entryIds: [b, a, c] }))
      .toBe(`lançado por ${name(b)} · ${name(a)} e ${name(c)} confirmaram`)
    expect(joinNames([])).toBe('')
  })

  it('sem contestação, o resultado dos jogadores vale sozinho', () => {
    const t = started()
    const round = currentRound(t)!
    const [pod1, pod2] = round.pods as [typeof round.pods[0], typeof round.pods[0]]
    const win1 = { kind: 'win' as const, winnerId: pod1.playerIds[2]! }
    const reports = [report(t, pod1.table, 0, win1), report(t, pod1.table, 1, win1)]
    expect(applyPlayerReports(t, reports)).toEqual({ applied: [pod1.table], contested: [], withdrawn: [] })
    expect(pod1.result).toEqual(win1)
    expect(pod1.resultBy).toBe('players')
    expect(pod2.result).toBeUndefined()
    expect(pendingTables(t, reports)).toEqual([])
    // Aplicar de novo não muda nada.
    expect(applyPlayerReports(t, reports)).toEqual({ applied: [], contested: [], withdrawn: [] })

    // Quem lançou troca o próprio lançamento (e o colega também): vale o novo.
    const win2 = { kind: 'win' as const, winnerId: pod1.playerIds[3]! }
    const changed = [report(t, pod1.table, 0, win2), report(t, pod1.table, 1, win2)]
    expect(applyPlayerReports(t, changed).applied).toEqual([pod1.table])
    expect(pod1.result).toEqual(win2)
  })

  it('contestação: a mesa volta a ficar sem resultado até o organizador decidir', () => {
    const t = started()
    const round = currentRound(t)!
    const pod = round.pods[0]!
    const win = { kind: 'win' as const, winnerId: pod.playerIds[0]! }
    const first = [report(t, pod.table, 0, win)]
    applyPlayerReports(t, first)
    expect(pod.result).toEqual(win)

    const contested = [...first, report(t, pod.table, 3, { kind: 'win', winnerId: pod.playerIds[3]! })]
    expect(applyPlayerReports(t, contested)).toEqual({ applied: [], contested: [pod.table], withdrawn: [] })
    expect(pod.result).toBeUndefined()
    expect(pod.resultBy).toBeUndefined()
    expect(pendingTables(t, contested)).toEqual([pod.table])
    // Continua pendente enquanto houver versões diferentes.
    expect(applyPlayerReports(t, contested)).toEqual({ applied: [], contested: [], withdrawn: [] })

    // O organizador escolhe: daí em diante, os lançamentos não mudam a mesa.
    reportResult(t, round.number, pod.table, win)
    expect(pod.resultBy).toBeUndefined()
    expect(applyPlayerReports(t, contested)).toEqual({ applied: [], contested: [], withdrawn: [] })
    expect(applyPlayerReports(t, [report(t, pod.table, 2, { kind: 'win', winnerId: pod.playerIds[2]! })]).applied).toEqual([])
    expect(pod.result).toEqual(win)
  })

  it('desfazer o único lançamento tira o resultado que tinha vindo dos jogadores', () => {
    const t = started()
    const pod = currentRound(t)!.pods[1]!
    applyPlayerReports(t, [report(t, pod.table, 1, { kind: 'win', winnerId: pod.playerIds[1]! })])
    expect(pod.result).toBeDefined()
    expect(applyPlayerReports(t, [])).toEqual({ applied: [], contested: [], withdrawn: [pod.table] })
    expect(pod.result).toBeUndefined()
  })

  it('não mexe em rodada que já acabou nem em torneio encerrado', () => {
    const t = started()
    const round = currentRound(t)!
    const stale = round.pods.map(p => report(t, p.table, 0, { kind: 'win', winnerId: p.playerIds[0]! }))
    for (const p of round.pods) reportResult(t, round.number, p.table, { kind: 'win', winnerId: p.playerIds[1]! })
    advance(t, seededRng(4))
    expect(applyPlayerReports(t, stale)).toEqual({ applied: [], contested: [], withdrawn: [] })
    t.status = 'finished'
    expect(applyPlayerReports(t, stale.map(r => ({ ...r, round: currentRound(t)!.number })))).toEqual({ applied: [], contested: [], withdrawn: [] })
  })
})
