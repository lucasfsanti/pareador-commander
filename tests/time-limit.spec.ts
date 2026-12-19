import { describe, expect, it } from 'vitest'
import {
  isFullyUntimed, isTopCutUntimed, isUntimed, normalizeSettings, setFullyUntimed, setTopCutUntimed, setUntimed, timeStagesOf,
  untimedStagesOf,
} from '../app/domain/settings'
import { createTournament, roundsSummary, roundsTimeLabel, roundTimeLimit, timeStageOf } from '../app/domain/tournament'
import type { PairingMethod, TimeStage, TopCutSize } from '../app/domain/types'

const semifinal = { stage: 'top' as const, label: 'Semifinal' }
const final = { stage: 'top' as const, label: 'Final' }
const swiss = { stage: 'swiss' as const, label: 'Rodada 2' }

function tournament(untimedStages?: TimeStage[], method: PairingMethod = 'swiss', topCut: TopCutSize = 16) {
  return createTournament({
    roundMinutes: 60,
    topCutMinutes: 90,
    topCut,
    untimedStages,
    pairing: { method, incompletePods: 'threes', seating: 'balanced', avoidRematches: true },
  })
}

describe('Sem limite de tempo: etapas', () => {
  it('cada rodada cai na sua etapa: rodadas, semifinal ou final (e as finais do Playoffs)', () => {
    expect(timeStageOf()).toBe('rounds')
    expect(timeStageOf(swiss)).toBe('rounds')
    expect(timeStageOf(semifinal)).toBe('semifinal')
    expect(timeStageOf(final)).toBe('final')
    expect(timeStageOf({ stage: 'top', label: 'Finais' })).toBe('final')
  })

  it('as etapas que o torneio tem dependem do top cut e do formato', () => {
    const s = (method: PairingMethod, topCut: TopCutSize) => timeStagesOf({ pairing: { method } as never, topCut })
    expect(s('swiss', 0)).toEqual(['rounds'])
    expect(s('random', 4)).toEqual(['rounds', 'final'])
    expect(s('swiss', 10)).toEqual(['rounds', 'semifinal', 'final'])
    expect(s('swiss', 16)).toEqual(['rounds', 'semifinal', 'final'])
    expect(s('playoffs', 0)).toEqual(['rounds', 'final'])
  })

  it('sem escolha salva: tudo com tempo; no Playoffs, tudo sem limite (backups antigos)', () => {
    expect(untimedStagesOf(tournament().settings)).toEqual([])
    const playoffs = tournament(undefined, 'playoffs', 0)
    expect(untimedStagesOf(playoffs.settings)).toEqual(['rounds', 'semifinal', 'final'])
    expect(roundTimeLimit(playoffs, swiss)).toBeUndefined()
    expect(roundTimeLimit(playoffs, { stage: 'top', label: 'Finais' })).toBeUndefined()
  })

  it('só a final sem limite: rodadas e semifinais seguem com o tempo configurado', () => {
    const t = tournament(['final'])
    expect(roundTimeLimit(t, swiss)).toBe(60)
    expect(roundTimeLimit(t, semifinal)).toBe(90)
    expect(roundTimeLimit(t, final)).toBeUndefined()
    expect(roundsSummary(t)).toBe('4 rodadas de 60 min')
    expect(roundsTimeLabel(t)).toBe('60 min')
  })

  it('só as rodadas sem limite: o top cut continua com tempo', () => {
    const t = tournament(['rounds'])
    expect(roundTimeLimit(t, swiss)).toBeUndefined()
    expect(roundTimeLimit(t)).toBeUndefined()
    expect(roundTimeLimit(t, semifinal)).toBe(90)
    expect(roundTimeLimit(t, final)).toBe(90)
    expect(roundsSummary(t)).toBe('4 rodadas sem limite de tempo')
    expect(roundsTimeLabel(t)).toBe('sem limite de tempo')
  })

  it('Playoffs com tempo nas rodadas 1 e 2 e finais sem limite', () => {
    const t = tournament(['final'], 'playoffs', 0)
    expect(roundTimeLimit(t, { stage: 'swiss', label: 'Rodada 1' })).toBe(60)
    expect(roundTimeLimit(t, { stage: 'top', label: 'Finais' })).toBeUndefined()
    expect(roundsSummary(t)).toBe('Playoffs · 2 rodadas de 60 min e finais')
  })

  it('liga e desliga uma etapa ou o torneio todo', () => {
    const t = tournament()
    setUntimed(t.settings, 'semifinal', true)
    expect(t.settings.untimedStages).toEqual(['semifinal'])
    expect(isFullyUntimed(t.settings)).toBe(false)
    setFullyUntimed(t.settings, true)
    expect(isFullyUntimed(t.settings)).toBe(true)
    setUntimed(t.settings, 'rounds', false)
    expect(t.settings.untimedStages).toEqual(['semifinal', 'final'])
    expect(isUntimed(t.settings, 'rounds')).toBe(false)
    setFullyUntimed(t.settings, false)
    expect(t.settings.untimedStages).toEqual([])
  })

  it('no Playoffs, desligar uma etapa guarda as outras sem limite', () => {
    const t = tournament(undefined, 'playoffs', 0)
    setUntimed(t.settings, 'rounds', false)
    expect(roundTimeLimit(t, swiss)).toBe(60)
    expect(roundTimeLimit(t, { stage: 'top', label: 'Finais' })).toBeUndefined()
    expect(isFullyUntimed(t.settings)).toBe(false)
  })

  it('o torneio todo vale pelas etapas que ele tem (sem top cut, basta as rodadas)', () => {
    const t = tournament(['rounds'], 'swiss', 0)
    expect(isFullyUntimed(t.settings)).toBe(true)
    t.settings.topCut = 4
    expect(isFullyUntimed(t.settings)).toBe(false)
  })

  it('backup com etapas repetidas ou desconhecidas é limpo; sem o campo, continua sem ele', () => {
    expect(normalizeSettings({ untimedStages: ['final', 'x' as TimeStage, 'final', 'rounds'] }).untimedStages).toEqual(['rounds', 'final'])
    expect('untimedStages' in normalizeSettings({})).toBe(false)
  })
})

describe('Sem limite de tempo: todo o top cut', () => {
  it('liga semifinais e final juntas e deixa as rodadas como estão', () => {
    const t = tournament(['rounds'])
    expect(isTopCutUntimed(t.settings)).toBe(false)
    setTopCutUntimed(t.settings, true)
    expect(t.settings.untimedStages).toEqual(['rounds', 'semifinal', 'final'])
    expect(isTopCutUntimed(t.settings)).toBe(true)
    setTopCutUntimed(t.settings, false)
    expect(t.settings.untimedStages).toEqual(['rounds'])
    expect(roundTimeLimit(t, semifinal)).toBe(90)
    expect(roundTimeLimit(t, final)).toBe(90)
  })

  it('só a final sem limite não conta como todo o top cut; sem top cut, nunca', () => {
    expect(isTopCutUntimed(tournament(['final']).settings)).toBe(false)
    expect(isTopCutUntimed(tournament(['semifinal', 'final'], 'swiss', 0).settings)).toBe(false)
    expect(isTopCutUntimed(tournament(['final'], 'swiss', 4).settings)).toBe(true)
  })
})
