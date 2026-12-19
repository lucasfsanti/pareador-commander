// @vitest-environment happy-dom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTimer } from '@countergamehouse/time-walk/app/composables/useTimer'
import { useTimerList } from '@countergamehouse/time-walk/app/composables/useTimerList'
import { createTournament } from '../app/domain/tournament'
import type { Round, TimeStage } from '../app/domain/types'

// Os composables do Time Walk chegam por auto-import no Nuxt; aqui, como globais.
vi.stubGlobal('useTimerList', useTimerList)
vi.stubGlobal('useTimer', useTimer)
vi.stubGlobal('useTimerSync', () => () => {})

let useRoundTimer: typeof import('../app/composables/useRoundTimer').useRoundTimer
beforeAll(async () => {
  ({ useRoundTimer } = await import('../app/composables/useRoundTimer'))
})

const entry = () => useTimerList().timers.value[0]!

function tournament(untimedStages: TimeStage[]) {
  return createTournament({ roundMinutes: 60, topCutMinutes: 90, topCut: 4, untimedStages })
}
const roundOf = (stage: Round['stage'], label: string): Round => ({ number: 1, stage, label, pods: [] })

describe('Timer da rodada: sem limite de tempo', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useRoundTimer()
    useTimer(entry().timerId).stopTimer()
  })
  afterEach(() => vi.useRealTimers())

  it('etapa sem limite começa em 00:00 e conta para cima; com tempo, conta para baixo', () => {
    const timer = useRoundTimer()
    const t = tournament(['final'])
    timer.startRound(t, roundOf('top', 'Final'))
    expect(entry().countUp).toBe(true)
    vi.advanceTimersByTime(65_000)
    expect(entry().currentTime).toBe(65)

    timer.startRound(t, roundOf('swiss', 'Rodada 1'))
    expect(entry().countUp).toBe(false)
    vi.advanceTimersByTime(5_000)
    expect(entry().currentTime).toBe(60 * 60 - 5)
  })

  it('antes de iniciar, o timer parado já mostra o modo da etapa', () => {
    const timer = useRoundTimer()
    const t = tournament(['final'])
    timer.startRound(t, roundOf('swiss', 'Rodada 4'))
    useTimer(entry().timerId).stopTimer()
    timer.prepareRound(t, roundOf('top', 'Final'))
    expect(entry().countUp).toBe(true)
    expect(entry().currentTime).toBe(0)
    timer.prepareRound(t, roundOf('swiss', 'Rodada 5'))
    expect(entry().countUp).toBe(false)
    expect(entry().currentTime).toBe(60 * 60)
  })

  it('mudar para sem limite no meio da rodada continua do tempo já jogado, correndo', () => {
    const timer = useRoundTimer()
    const t = tournament([])
    const round = roundOf('swiss', 'Rodada 1')
    timer.startRound(t, round)
    vi.advanceTimersByTime(10 * 60_000)
    t.settings.untimedStages = ['rounds']
    timer.prepareRound(t, round)
    expect(entry().countUp).toBe(true)
    expect(entry().interval).not.toBeNull()
    expect(entry().currentTime).toBe(10 * 60)
    vi.advanceTimersByTime(60_000)
    expect(entry().currentTime).toBe(11 * 60)

    // E de volta: mostra o que falta dos 60 min.
    t.settings.untimedStages = []
    timer.prepareRound(t, round)
    expect(entry().countUp).toBe(false)
    expect(entry().currentTime).toBe(49 * 60)
  })

  it('timer correndo de uma rodada ainda não iniciada não é mexido', () => {
    const timer = useRoundTimer()
    const t = tournament(['final'])
    timer.startRound(t, roundOf('swiss', 'Rodada 4'))
    vi.advanceTimersByTime(1_000)
    timer.prepareRound(t, roundOf('top', 'Final'))
    expect(entry().countUp).toBe(false)
    expect(entry().interval).not.toBeNull()
  })
})
