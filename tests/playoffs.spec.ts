import { describe, expect, it } from 'vitest'
import { seededRng } from '@countergamehouse/libs/evento/random'
import { toCloudPayload } from '../app/domain/cloud'
import { applyRegistrations } from '../app/domain/registrations'
import { canSwapPlayers, CONSOLATION_LABEL, FINAL_LABEL, listsHiddenFromOrganizer, playoffsOpenSpots, playoffsRosterProblem, swapPlayers } from '../app/domain/playoffs'
import { resultImageData } from '../app/domain/resultImage'
import { computeStandings, consolationWinnerId, finalCutLine, finalistIds, finalStandings } from '../app/domain/standings'
import {
  addPlayer, advance, createTournament, currentRound, dropPlayer, nextStep, podTitle, reportResult, resultKindFor, roundProgress, roundsSummary, roundTimeLimit,
  undoCurrentRound,
} from '../app/domain/tournament'
import type { Tournament } from '../app/domain/types'

function playoffs(n = 8, scoring = {}): Tournament {
  const t = createTournament({ pairing: { method: 'playoffs', incompletePods: 'threes', seating: 'balanced', avoidRematches: true }, ...scoring })
  const rng = seededRng(3)
  for (let i = 1; i <= n; i++) addPlayer(t, { name: `J${i}`, email: `j${i}@x.com` }, rng)
  return t
}

const names = (t: Tournament, ids: string[]) => ids.map(i => t.players.find(p => p.id === i)!.name).sort()

/** Vitória do primeiro assento de cada mesa da rodada atual. */
function firstSeatWins(t: Tournament) {
  const round = currentRound(t)!
  for (const pod of round.pods) reportResult(t, round.number, pod.table, { kind: 'win', winnerId: pod.playerIds[0]! })
}

describe('Playoffs', () => {
  it('só começa com exatamente 8 jogadores ativos', () => {
    expect(nextStep(playoffs(7))).toEqual({ kind: 'blocked', reason: 'O Playoffs precisa de exatamente 8 jogadores ativos (agora: 7).' })
    // 9 só num backup antigo (hoje o 9º não entra): continua bloqueado.
    const nine = playoffs(8)
    nine.players.push({ ...nine.players[0]!, id: 'j9', name: 'J9', email: 'j9@x.com' })
    expect(nextStep(nine).kind).toBe('blocked')
    expect(nextStep(playoffs(8))).toEqual({ kind: 'playoffs', number: 1 })
  })

  it('rodada 1: duas mesas de 4 com os 8 jogadores', () => {
    const t = playoffs()
    const r1 = advance(t, seededRng(1))!
    expect(r1.label).toBe('Rodada 1')
    expect(r1.stage).toBe('swiss')
    expect(r1.pods.map(p => p.playerIds.length)).toEqual([4, 4])
    expect(new Set(r1.pods.flatMap(p => p.playerIds)).size).toBe(8)
    expect(t.status).toBe('swiss')
    expect(roundProgress(t, r1)).toBe('Rodada 1 de 3')
  })

  it('torneio completo: vencedores das rodadas 1 e 2 fazem a final; os outros 4, a consolação', () => {
    const t = playoffs()
    const rng = seededRng(5)
    const r1 = advance(t, rng)!
    firstSeatWins(t)
    const r1Winners = r1.pods.map(p => p.playerIds[0]!)

    const r2 = advance(t, rng)!
    expect(r2.label).toBe('Rodada 2')
    expect(r2.pods.map(p => p.playerIds.length)).toEqual([3, 3])
    expect(r2.advancedIds).toEqual(r1Winners)
    expect(r2.pods.flatMap(p => p.playerIds).some(i => r1Winners.includes(i))).toBe(false)
    // Duas mesas de 3 com 3+3 vindos das mesas da rodada 1: o mínimo é um reencontro por mesa (2+1 e 1+2).
    for (const pod of r2.pods) {
      const fromTable1 = pod.playerIds.filter(i => r1.pods[0]!.playerIds.includes(i)).length
      expect([1, 2]).toContain(fromTable1)
    }
    firstSeatWins(t)
    const r2Winners = r2.pods.map(p => p.playerIds[0]!)

    const finals = advance(t, rng)!
    expect(finals.label).toBe('Finais')
    expect(finals.stage).toBe('top')
    expect(t.status).toBe('top')
    const [final, consolation] = finals.pods
    expect(final!.label).toBe(FINAL_LABEL)
    expect(podTitle(final!)).toBe('Final')
    expect(consolation!.label).toBe(CONSOLATION_LABEL)
    expect(names(t, final!.playerIds)).toEqual(names(t, [...r1Winners, ...r2Winners]))
    expect(consolation!.playerIds).toHaveLength(4)
    expect(roundProgress(t, finals)).toBe('Finais')
    expect(resultKindFor(t, finals)).toBe('wdl')

    const champion = final!.playerIds[2]!
    const consolationWinner = consolation!.playerIds[1]!
    reportResult(t, 3, 1, { kind: 'win', winnerId: champion })
    reportResult(t, 3, 2, { kind: 'win', winnerId: consolationWinner })
    expect(nextStep(t)).toEqual({ kind: 'finish' })
    expect(advance(t, rng)).toBeNull()
    expect(t.status).toBe('finished')
    expect(t.championId).toBe(champion)

    // Classificação: campeão, os outros 3 finalistas, o vencedor da consolação e os outros 3.
    const final4 = finalStandings(t)
    expect(final4[0]!.player.id).toBe(champion)
    expect(names(t, final4.slice(1, 4).map(s => s.player.id))).toEqual(names(t, final!.playerIds.filter(i => i !== champion)))
    expect(final4[4]!.player.id).toBe(consolationWinner)
    expect(finalistIds(t)).toHaveLength(3)
    expect(finalCutLine(t)).toBe(4)
    expect(consolationWinnerId(t)).toBe(consolationWinner)

    // No banco, só a mesa "Final" conta como final (a consolação tem nome próprio).
    const matches = toCloudPayload(t).matches.filter(m => m.round_number === 3)
    expect(matches.map(m => m.label)).toEqual(['Final', 'Consolação'])

    const image = resultImageData(t, computeStandings(t))
    expect(image.summary).toBe('8 jogadores · Playoffs')
    expect(image.cutLine).toBe(4)
    expect(image.rows.filter(r => r.finalist)).toHaveLength(3)
  })

  it('empate: avança quem está melhor na classificação', () => {
    const t = playoffs()
    const rng = seededRng(9)
    const r1 = advance(t, rng)!
    const [a, b] = r1.pods[0]!.playerIds
    reportResult(t, 1, 1, { kind: 'draw', drawIds: [a!, b!] })
    reportResult(t, 1, 2, { kind: 'win', winnerId: r1.pods[1]!.playerIds[0]! })
    const better = computeStandings(t).find(s => s.player.id === a || s.player.id === b)!.player.id
    const r2 = advance(t, rng)!
    expect(r2.advancedIds).toContain(better)
    expect(r2.pods.flatMap(p => p.playerIds)).toContain(better === a ? b : a)
  })

  it('pontuação por colocação: rodadas 1 e 2 pedem a ordem; as finais, só o vencedor', () => {
    const t = playoffs(8, { scoring: { type: 'placement', win: 5, draw: 1, loss: 0, placement: [4, 3, 2, 1, 0], bye: 3 } })
    const r1 = advance(t, seededRng(2))!
    expect(resultKindFor(t, r1)).toBe('ranking')
    for (const pod of r1.pods) reportResult(t, 1, pod.table, { kind: 'ranking', order: [...pod.playerIds] })
    const r2 = advance(t, seededRng(2))!
    expect(r2.advancedIds).toEqual(r1.pods.map(p => p.playerIds[0]))
  })

  it('montar as mesas à mão: troca jogadores de mesa antes do resultado', () => {
    const t = playoffs()
    const r1 = advance(t, seededRng(4))!
    const a = r1.pods[0]!.playerIds[1]!
    const b = r1.pods[1]!.playerIds[3]!
    expect(canSwapPlayers(t, r1)).toBe(true)
    swapPlayers(t, a, b)
    expect(r1.pods[0]!.playerIds[1]).toBe(b)
    expect(r1.pods[1]!.playerIds[3]).toBe(a)

    reportResult(t, 1, 1, { kind: 'win', winnerId: b })
    expect(() => swapPlayers(t, b, a)).toThrow('Limpe o resultado')
    reportResult(t, 1, 2, { kind: 'win', winnerId: a })
    advance(t, seededRng(4))
    firstSeatWins(t)
    const finals = advance(t, seededRng(4))!
    expect(canSwapPlayers(t, finals)).toBe(false)
    expect(() => swapPlayers(t, finals.pods[0]!.playerIds[0]!, finals.pods[1]!.playerIds[0]!)).toThrow('finais')
  })

  it('não troca jogadores fora do Playoffs', () => {
    const t = createTournament()
    for (let i = 1; i <= 8; i++) addPlayer(t, { name: `J${i}` })
    const r1 = advance(t, seededRng(1))!
    expect(canSwapPlayers(t, r1)).toBe(false)
    expect(() => swapPlayers(t, r1.pods[0]!.playerIds[0]!, r1.pods[1]!.playerIds[0]!)).toThrow('Playoffs')
  })

  it('inscrições fecham na rodada 1 (nem o organizador nem o site acrescentam jogadores)', () => {
    const t = playoffs()
    advance(t, seededRng(1))
    expect(() => addPlayer(t, { name: 'Atrasado' })).toThrow('Playoffs já começou')
    applyRegistrations(t, [{ playerId: 'p-novo', name: 'Online', email: 'online@x.com', updatedAt: '2026-12-18T10:00:00Z' }])
    expect(t.players).toHaveLength(8)
  })

  it('desfazer as finais volta à rodada 2', () => {
    const t = playoffs()
    const rng = seededRng(6)
    advance(t, rng)
    firstSeatWins(t)
    advance(t, rng)
    firstSeatWins(t)
    advance(t, rng)
    undoCurrentRound(t)
    expect(t.status).toBe('swiss')
    expect(t.rounds).toHaveLength(2)
    expect(nextStep(t)).toEqual({ kind: 'playoffs', number: 3 })
  })

  it('drop de um finalista: a final fica com 3', () => {
    const t = playoffs()
    const rng = seededRng(8)
    const r1 = advance(t, rng)!
    firstSeatWins(t)
    dropPlayer(t, r1.pods[0]!.playerIds[0]!)
    advance(t, rng)
    firstSeatWins(t)
    const finals = advance(t, rng)!
    expect(finals.pods[0]!.playerIds).toHaveLength(3)
    expect(finals.pods[1]!.playerIds).toHaveLength(4)
  })

  it('o nome da mesa: Mesa N, Bye ou o nome próprio', () => {
    expect(podTitle({ table: 2, playerIds: [] })).toBe('Mesa 2')
    expect(podTitle({ table: 3, playerIds: [], bye: true })).toBe('Bye')
    expect(podTitle({ table: 2, playerIds: [], label: CONSOLATION_LABEL })).toBe('Consolação')
  })
})

describe('Playoffs: sem limite de tempo', () => {
  it('o timer conta a partir de 00:00, sem tempo de rodada; os outros formatos seguem com tempo', () => {
    const t = playoffs(8)
    expect(roundTimeLimit(t, { stage: 'swiss' })).toBeUndefined()
    expect(roundTimeLimit(t, { stage: 'top' })).toBeUndefined()
    expect(roundsSummary(t)).toBe('Playoffs · 2 rodadas e finais, sem limite de tempo')
    const swiss = createTournament({ roundMinutes: 60, topCutMinutes: 90 })
    expect(roundTimeLimit(swiss, { stage: 'swiss' })).toBe(60)
    expect(roundTimeLimit(swiss, { stage: 'top' })).toBe(90)
  })
})

describe('Playoffs: jogadores na criação e listas', () => {
  const roster = (n = 8) => Array.from({ length: n }, (_, i) => ({ name: `Jogador ${i + 1}`, email: i % 2 ? '' : `j${i + 1}@x.com` }))

  it('até 8 nomes (pode faltar alguém), sem nome nem e-mail repetido; e-mail é opcional', () => {
    expect(playoffsRosterProblem(roster())).toBeUndefined()
    expect(playoffsRosterProblem([...roster(5), { name: ' ', email: '' }])).toBeUndefined()
    expect(playoffsRosterProblem([])).toBeUndefined()
    expect(playoffsRosterProblem(roster(9))).toBe('O Playoffs tem só 8 jogadores.')
    expect(playoffsRosterProblem([...roster(7), { name: 'jogador 1', email: '' }])).toBe('Nome repetido: jogador 1.')
    expect(playoffsRosterProblem([...roster(7), { name: 'Outro', email: 'J1@x.com' }])).toBe('E-mail repetido: J1@x.com.')
    expect(playoffsRosterProblem([...roster(7), { name: 'Outro', email: 'sem-arroba' }])).toBe('E-mail inválido: sem-arroba.')
  })

  it('jogadores do cadastro: o mesmo cadastro duas vezes é erro; homônimos de cadastros diferentes, não', () => {
    const base = roster(6)
    expect(playoffsRosterProblem([...base, { name: 'João', email: '', playerId: 'p1' }, { name: 'João', email: '', playerId: 'p2' }])).toBeUndefined()
    expect(playoffsRosterProblem([...base, { name: 'João', email: '', playerId: 'p1' }, { name: 'João', email: '', playerId: 'p1' }])).toBe('Jogador repetido: João.')
  })

  it('criado com menos de 8, completa depois; o 9º não entra e a rodada 1 espera os 8', () => {
    const t = createTournament({ pairing: { method: 'playoffs', incompletePods: 'threes', seating: 'balanced', avoidRematches: true } })
    for (let i = 1; i <= 6; i++) addPlayer(t, { name: `J${i}`, source: 'manual' })
    expect(playoffsOpenSpots(t)).toBe(2)
    expect(nextStep(t)).toEqual({ kind: 'blocked', reason: 'O Playoffs precisa de exatamente 8 jogadores ativos (agora: 6).' })
    addPlayer(t, { name: 'J7', source: 'manual' })
    addPlayer(t, { name: 'J8', source: 'manual' })
    expect(playoffsOpenSpots(t)).toBe(0)
    expect(() => addPlayer(t, { name: 'J9', source: 'manual' })).toThrow('O Playoffs já tem os 8 jogadores.')
    expect(nextStep(t)).toEqual({ kind: 'playoffs', number: 1 })
  })

  it('o jogador escolhido no cadastro entra ligado à conta: a lista que ele manda entra nele', () => {
    const t = createTournament({ pairing: { method: 'playoffs', incompletePods: 'threes', seating: 'balanced', avoidRematches: true } })
    addPlayer(t, { name: 'Ana', playerId: 'conta-ana', source: 'manual' })
    applyRegistrations(t, [{ playerId: 'conta-ana', name: 'Ana Souza', email: 'ana@x.com', updatedAt: '2026-12-18T10:00:00Z', decklist: '1 Sol Ring' }])
    expect(t.players).toHaveLength(1)
    expect(t.players[0]).toMatchObject({ name: 'Ana Souza', decklist: '1 Sol Ring' })
  })

  it('a lista que o jogador manda pelo site entra no inscrito com o mesmo e-mail; quem não foi inscrito não entra', () => {
    const t = playoffs()
    applyRegistrations(t, [
      { playerId: 'conta-j3', name: 'J3', email: 'j3@x.com', updatedAt: '2026-12-18T10:00:00Z', decklist: '1 Sol Ring', commander: 'Kinnan, Bonder Prodigy' },
      { playerId: 'conta-estranho', name: 'Estranho', email: 'outro@x.com', updatedAt: '2026-12-18T10:00:00Z' },
    ])
    expect(t.players).toHaveLength(8)
    const j3 = t.players.find(p => p.email === 'j3@x.com')!
    expect(j3).toMatchObject({ playerId: 'conta-j3', decklist: '1 Sol Ring', commander: 'Kinnan, Bonder Prodigy', source: 'manual' })
  })

  it('listas secretas para o organizador até o fim, só no Playoffs', () => {
    const t = playoffs()
    expect(listsHiddenFromOrganizer(t)).toBe(true)
    t.status = 'finished'
    expect(listsHiddenFromOrganizer(t)).toBe(false)
    expect(listsHiddenFromOrganizer(createTournament())).toBe(false)
  })
})
