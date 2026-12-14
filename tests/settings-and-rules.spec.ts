import { describe, expect, it } from 'vitest'
import { podPlan } from '../app/domain/pods'
import { seededRng } from '@countergamehouse/libs/evento/random'
import { DEFAULT_SETTINGS, matchingPreset, normalizeSettings, SCORING_PRESETS } from '../app/domain/settings'
import { computeStandings } from '../app/domain/standings'
import { addPlayer, advance, createTournament, currentRound, hasReportedResults, reportResult, undoCurrentRound } from '../app/domain/tournament'
import type { Tournament, TournamentSettings } from '../app/domain/types'

function withPlayers(n: number, settings: Partial<TournamentSettings> = {}): Tournament {
  const t = createTournament(settings)
  const rng = seededRng(11)
  for (let i = 1; i <= n; i++) addPlayer(t, { name: `J${i}` }, rng)
  return t
}

describe('padrões de um torneio novo', () => {
  it('4 rodadas de 60 min, suíço, mesas de 3, assento equilibrado, evita reencontros, cEDH 5/1/0, sem top cut', () => {
    const s = normalizeSettings({})
    expect(s.swissRounds).toBe(4)
    expect(s.roundMinutes).toBe(60)
    expect(s.pairing).toEqual({ method: 'swiss', incompletePods: 'threes', seating: 'balanced', avoidRematches: true })
    expect(s.scoring.type).toBe('wdl')
    expect(matchingPreset(s.scoring)?.label).toBe('cEDH (5 / 1 / 0)')
    expect(s.topCut).toBe(0)
  })
})

describe('normalizeSettings', () => {
  it('descarta os turnos extras de torneios antigos', () => {
    expect(normalizeSettings({ name: 'Antigo', extraTurns: 3 } as never)).not.toHaveProperty('extraTurns')
  })

  it('migra o formato antigo (points) e completa os padrões', () => {
    const s = normalizeSettings({ name: 'Antigo', roundMinutes: 75, points: { win: 3, draw: 1, loss: 0 } } as never)
    expect(s.scoring).toMatchObject({ type: 'wdl', win: 3, draw: 1, loss: 0, bye: 3 })
    expect(s.pairing).toEqual(DEFAULT_SETTINGS.pairing)
    expect(s.topCutMinutes).toBe(75)
    expect('points' in s).toBe(false)
  })
})

describe('modelos de pontuação', () => {
  it('reconhece o modelo correspondente à pontuação atual', () => {
    expect(matchingPreset(DEFAULT_SETTINGS.scoring)?.label).toBe('cEDH (5 / 1 / 0)')
    expect(matchingPreset({ ...DEFAULT_SETTINGS.scoring, win: 3 })?.label).toBe('Clássico (3 / 1 / 0)')
    expect(matchingPreset({ ...DEFAULT_SETTINGS.scoring, type: 'placement' })?.label).toBe('Colocação (4 / 3 / 2 / 1)')
  })

  it('nenhum modelo quando a pontuação é personalizada', () => {
    expect(matchingPreset({ ...DEFAULT_SETTINGS.scoring, win: 7 })).toBeUndefined()
    expect(matchingPreset({ ...DEFAULT_SETTINGS.scoring, type: 'placement', placement: [5, 3, 1, 0, 0] })).toBeUndefined()
  })

  it('cada modelo aplicado é reconhecido', () => {
    for (const preset of SCORING_PRESETS) {
      expect(matchingPreset({ ...DEFAULT_SETTINGS.scoring, ...preset.scoring })).toBe(preset)
    }
  })
})

describe('byes', () => {
  it('podPlan: só mesas de 4 e o excedente fica de bye', () => {
    expect(podPlan(10, 'byes')).toEqual({ sizes: [4, 4], byes: 2 })
    expect(podPlan(13, 'byes')).toEqual({ sizes: [4, 4, 4], byes: 1 })
    expect(podPlan(3, 'byes')).toEqual({ sizes: [3], byes: 0 })
    expect(podPlan(10, 'threes')).toEqual({ sizes: [4, 3, 3], byes: 0 })
  })

  it('dá bye com pontos configuráveis e não repete o bye enquanto houver alternativa', () => {
    const rng = seededRng(5)
    const t = withPlayers(10, { pairing: { ...DEFAULT_SETTINGS.pairing, incompletePods: 'byes' }, scoring: { ...DEFAULT_SETTINGS.scoring, bye: 2 } })
    const got = new Set<string>()
    for (let r = 1; r <= 3; r++) {
      const round = advance(t, rng)!
      const byes = round.pods.filter(p => p.bye)
      expect(byes).toHaveLength(2)
      expect(round.pods.filter(p => !p.bye).every(p => p.playerIds.length === 4)).toBe(true)
      for (const b of byes) {
        expect(got.has(b.playerIds[0]!)).toBe(false)
        got.add(b.playerIds[0]!)
      }
      expect(hasReportedResults(round)).toBe(false)
      for (const pod of round.pods.filter(p => !p.bye)) reportResult(t, round.number, pod.table, { kind: 'win', winnerId: pod.playerIds[0]! })
    }
    const firstBye = [...got][0]!
    expect(computeStandings(t).find(s => s.player.id === firstBye)!.byes).toBe(1)
  })

  it('permite desfazer rodada que só tem byes automáticos', () => {
    const t = withPlayers(9, { pairing: { ...DEFAULT_SETTINGS.pairing, incompletePods: 'byes' } })
    advance(t, seededRng(1))
    undoCurrentRound(t)
    expect(t.rounds).toHaveLength(0)
  })

  it('recusa resultado em mesa de bye', () => {
    const t = withPlayers(9, { pairing: { ...DEFAULT_SETTINGS.pairing, incompletePods: 'byes' } })
    const round = advance(t, seededRng(1))!
    const bye = round.pods.find(p => p.bye)!
    expect(() => reportResult(t, 1, bye.table, { kind: 'win', winnerId: bye.playerIds[0]! })).toThrow(/bye/)
  })
})

describe('pareamento aleatório', () => {
  it('ignora a pontuação e ainda evita reencontros', () => {
    const rng = seededRng(9)
    const t = withPlayers(16, { pairing: { ...DEFAULT_SETTINGS.pairing, method: 'random' } })
    const r1 = advance(t, rng)!
    for (const pod of r1.pods) reportResult(t, 1, pod.table, { kind: 'win', winnerId: pod.playerIds[0]! })
    const r2 = advance(t, rng)!
    const metBefore = (a: string, b: string) => r1.pods.some(p => p.playerIds.includes(a) && p.playerIds.includes(b))
    for (const pod of r2.pods) {
      for (const a of pod.playerIds) for (const b of pod.playerIds) if (a !== b) expect(metBefore(a, b)).toBe(false)
    }
    // No suíço os 4 vencedores iriam para a mesma mesa; no aleatório, não necessariamente.
    expect(r2.pods.map(p => p.playerIds.length)).toEqual([4, 4, 4, 4])
  })
})

describe('pontuação por colocação', () => {
  const placement = { ...DEFAULT_SETTINGS.scoring, type: 'placement' as const, placement: [4, 3, 2, 1, 0] }

  it('pontua pela ordem e exige a ordem completa', () => {
    const t = withPlayers(8, { scoring: placement })
    const round = advance(t, seededRng(2))!
    const pod = round.pods[0]!
    expect(() => reportResult(t, 1, pod.table, { kind: 'win', winnerId: pod.playerIds[0]! })).toThrow(/colocação/)
    expect(() => reportResult(t, 1, pod.table, { kind: 'ranking', order: pod.playerIds.slice(0, 3) })).toThrow(/todos/)
    const order = [...pod.playerIds].reverse()
    reportResult(t, 1, pod.table, { kind: 'ranking', order })
    const standings = computeStandings(t)
    expect(order.map(id => standings.find(s => s.player.id === id)!.points)).toEqual([4, 3, 2, 1])
    expect(standings.find(s => s.player.id === order[0])!.winRate).toBe(1)
  })

  it('no top cut volta a ser vencedor/empate', () => {
    const rng = seededRng(4)
    const t = withPlayers(8, { scoring: placement, swissRounds: 1, topCut: 4 })
    const round = advance(t, rng)!
    for (const pod of round.pods) reportResult(t, 1, pod.table, { kind: 'ranking', order: pod.playerIds })
    const final = advance(t, rng)!
    expect(final.stage).toBe('top')
    reportResult(t, final.number, 1, { kind: 'win', winnerId: final.pods[0]!.playerIds[2]! })
    advance(t, rng)
    expect(t.championId).toBe(final.pods[0]!.playerIds[2])
    expect(currentRound(t)).toBe(final)
  })
})

describe('limite de pair-down', () => {
  it('automático: vitória + empate; por colocação, 1º − 3º; valor escolhido vale', async () => {
    const { normalizeSettings, pairDownLimit } = await import('../app/domain/settings')
    expect(pairDownLimit(normalizeSettings())).toBe(6)
    expect(pairDownLimit(normalizeSettings({ scoring: { type: 'wdl', win: 3, draw: 1, loss: 0, placement: [4, 3, 2, 1, 0], bye: 3 } }))).toBe(4)
    expect(pairDownLimit(normalizeSettings({ scoring: { type: 'placement', win: 5, draw: 1, loss: 0, placement: [4, 3, 2, 1, 0], bye: 3 } }))).toBe(2)
    const custom = normalizeSettings()
    custom.pairing.maxPairDownGap = 10
    expect(pairDownLimit(custom)).toBe(10)
  })
})
