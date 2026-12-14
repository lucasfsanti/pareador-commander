import { describe, expect, it } from 'vitest'
import { identityGradient, identityStops } from '../app/domain/commanders'
import { seededRng } from '@countergamehouse/libs/evento/random'
import {
  imageColumns, resultImageData, resultImageFileName, shortUrl, SINGLE_COLUMN_MAX, splitIntoColumns,
} from '../app/domain/resultImage'
import { computeStandings } from '../app/domain/standings'
import { addPlayer, advance, createTournament, currentRound, reportResult, resultKindFor } from '../app/domain/tournament'
import type { Tournament } from '../app/domain/types'

function finished(n: number, settings = {}): Tournament {
  const rng = seededRng(11)
  const t = createTournament({ name: 'Liga cEDH Dezembro', date: '2026-12-04', ...settings })
  for (let i = 1; i <= n; i++) addPlayer(t, { name: `Jogador ${i}`, commander: i % 2 ? 'Kinnan, Bonder Prodigy' : 'Tymna the Weaver + Thrasios, Triton Hero' }, rng)
  while (t.status !== 'finished') {
    const round = advance(t, rng)
    if (!round) break
    for (const pod of currentRound(t)!.pods) {
      if (pod.bye) continue
      const winner = pod.playerIds[Math.floor(rng() * pod.playerIds.length)]!
      reportResult(t, round.number, pod.table, resultKindFor(t, round) === 'ranking'
        ? { kind: 'ranking', order: [winner, ...pod.playerIds.filter(id => id !== winner)] }
        : { kind: 'win', winnerId: winner })
    }
  }
  return t
}

describe('resultImageData', () => {
  it('torneio com top 4: campeão, finalistas e linha do corte', () => {
    const t = finished(12, { swissRounds: 3, topCut: 4 })
    const data = resultImageData(t, computeStandings(t), 'https://exemplo.com/eventos/abc/')
    expect(data.title).toBe('Liga cEDH Dezembro')
    expect(data.date).toBe('04 dezembro 26')
    expect(data.summary).toBe('12 jogadores · 3 rodadas · top 4')
    expect(data.cutLine).toBe(4)
    expect(data.url).toBe('exemplo.com/eventos/abc')
    expect(data.rows).toHaveLength(12)

    const champion = t.players.find(p => p.id === t.championId)!
    expect(data.champion?.name).toBe(champion.name)
    expect(data.rows.filter(r => r.champion).map(r => r.name)).toEqual([champion.name])
    // Final com os 4 do top cut: os outros 3 são finalistas, e todos estão entre os 4 primeiros do suíço.
    const finalists = data.rows.filter(r => r.finalist)
    expect(finalists).toHaveLength(3)
    // Classificação final: campeão em 1º e os outros finalistas logo depois.
    expect(data.rows[0]!.champion).toBe(true)
    expect(data.rows[0]!.rank).toBe(1)
    expect(data.rows.slice(1, 4).every(r => r.finalist)).toBe(true)
    expect(data.rows.map(r => r.rank)).toEqual(data.rows.map((_, i) => i + 1))
    expect(data.tiebreakers).toContain('somam o top cut')
  })

  it('OW% formatado em cada linha', () => {
    const t = finished(12, { swissRounds: 3, topCut: 4 })
    const data = resultImageData(t, computeStandings(t))
    expect(data.rows.every(r => /^\d+,\d%$/.test(r.ow))).toBe(true)
  })

  it('sem top cut: sem linha de corte nem "top" no resumo; retrospecto V-E-D', () => {
    const t = finished(8, { swissRounds: 2, topCut: 0 })
    const data = resultImageData(t, computeStandings(t))
    expect(data.cutLine).toBeUndefined()
    expect(data.summary).toBe('8 jogadores · 2 rodadas')
    expect(data.recordLabel).toBe('V-E-D')
    expect(data.rows[0]!.record).toMatch(/^\d+-\d+-\d+$/)
    expect(data.rows.some(r => r.finalist)).toBe(false)
    expect(data.url).toBeUndefined()
  })

  it('sem top cut: a linha do "top" marca quantos premiam', () => {
    const t = finished(8, { swissRounds: 2, topCut: 0 })
    const swiss = computeStandings(t)
    expect(resultImageData(t, swiss, undefined, { prizeTop: 3 }).cutLine).toBe(3)
    expect(resultImageData(t, swiss, undefined, { prizeTop: 0 }).cutLine).toBeUndefined()
    expect(resultImageData(t, swiss, undefined, { prizeTop: 8 }).cutLine).toBeUndefined()
  })

  it('com top cut, a linha é sempre a do top cut', () => {
    const t = finished(12, { swissRounds: 3, topCut: 4 })
    expect(resultImageData(t, computeStandings(t), undefined, { prizeTop: 8 }).cutLine).toBe(4)
  })

  it('comandantes parceiros aparecem encurtados', () => {
    const t = finished(8, { swissRounds: 1, topCut: 0 })
    const data = resultImageData(t, computeStandings(t))
    const partners = data.rows.find(r => r.commander?.includes('+'))!
    expect(partners.commanderText).toBe('Tymna the Weaver + Thrasios')
  })

  it('pontuação por colocação mostra 1º-outros', () => {
    const t = finished(8, { swissRounds: 1, topCut: 0, scoring: { type: 'placement', win: 5, draw: 1, loss: 0, bye: 5, placement: [4, 3, 2, 1] } })
    const data = resultImageData(t, computeStandings(t))
    expect(data.recordLabel).toBe('1º-outros')
    expect(data.rows[0]!.record).toMatch(/^\d+-\d+$/)
    expect(data.tiebreakers).toBe('Ordem: pontos → OW% → 1º lugares → sorteio')
  })

  it('nome do arquivo', () => {
    const t = createTournament({ name: 'Liga cEDH — Dezembro!', date: '2026-12-04' })
    expect(resultImageFileName(t)).toBe('liga-cedh-dezembro-2026-12-04-resultado.png')
  })
})

describe('colunas da imagem', () => {
  it('uma coluna até o limite, duas acima', () => {
    expect(imageColumns(SINGLE_COLUMN_MAX)).toBe(1)
    expect(imageColumns(SINGLE_COLUMN_MAX + 1)).toBe(2)
  })

  it('a primeira coluna fica com a metade arredondada para cima', () => {
    expect(splitIntoColumns([1, 2, 3, 4, 5], 2)).toEqual([[1, 2, 3], [4, 5]])
    expect(splitIntoColumns([1, 2, 3], 1)).toEqual([[1, 2, 3]])
  })

  it('encurta o endereço', () => {
    expect(shortUrl('https://a.com/b/')).toBe('a.com/b')
  })
})

describe('identityStops', () => {
  it('uma cor sólida; várias cores com trechos sólidos', () => {
    expect(identityStops('')).toEqual([{ offset: 0, color: '#9a9286' }])
    expect(identityStops('UB').map(s => s.offset)).toEqual([0.15, 0.35, 0.65, 0.85])
    expect(identityGradient('UB')).toBe('linear-gradient(90deg, #2f6fb0 15.0%, #2f6fb0 35.0%, #473f54 65.0%, #473f54 85.0%)')
  })
})
