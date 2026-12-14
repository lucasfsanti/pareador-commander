import { describe, expect, it } from 'vitest'
import { seededRng } from '@countergamehouse/libs/evento/random'
import { TV_SINGLE_COLUMN_MAX, tvColumns } from '../app/domain/telao'
import { addPlayer, advance, createTournament, currentRound, reportResult } from '../app/domain/tournament'
import { tickerItems } from '../app/utils/ticker'

describe('telão: classificação final', () => {
  it('uma coluna com poucos jogadores, duas acima do limite', () => {
    expect(TV_SINGLE_COLUMN_MAX).toBe(10)
    for (const n of [1, 8, 10]) expect(tvColumns(n)).toBe(1)
    for (const n of [11, 12, 20, 32]) expect(tvColumns(n)).toBe(2)
  })

  it('a faixa do torneio encerrado mostra o campeão', () => {
    const rng = seededRng(4)
    const t = createTournament({ swissRounds: 2, topCut: 4 })
    for (let i = 1; i <= 8; i++) addPlayer(t, { name: `Jogador ${i}` }, rng)
    while (t.status !== 'finished') {
      const round = advance(t, rng)
      if (!round) break
      for (const pod of currentRound(t)!.pods) {
        if (!pod.bye) reportResult(t, round.number, pod.table, { kind: 'win', winnerId: pod.playerIds[0]! })
      }
    }
    const champion = t.players.find(p => p.id === t.championId)!
    const items = tickerItems(t)
    expect(items[0]).toBe(`Campeão · ${champion.name}`)
    expect(items).toContain('Torneio encerrado')
    expect(items.some(i => i.includes('mesas com resultado'))).toBe(false)
  })
})
