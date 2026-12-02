import { describe, expect, it } from 'vitest'
import { assignSeats, pairSwiss, podSizes, type OpponentHistory } from '../app/domain/pods'
import { seededRng } from '../app/domain/random'

describe('podSizes', () => {
  it.each([
    [3, [3]], [4, [4]], [5, [5]], [6, [3, 3]], [7, [4, 3]], [8, [4, 4]],
    [9, [3, 3, 3]], [10, [4, 3, 3]], [13, [4, 3, 3, 3]], [16, [4, 4, 4, 4]], [17, [4, 4, 3, 3, 3]],
  ])('%i jogadores → %j', (n, expected) => {
    expect(podSizes(n)).toEqual(expected)
  })

  it('sempre cobre todos os jogadores com mesas de 3 a 5', () => {
    for (let n = 3; n <= 200; n++) {
      const sizes = podSizes(n)
      expect(sizes.reduce((a, b) => a + b, 0)).toBe(n)
      expect(sizes.every(s => s >= 3 && s <= 5)).toBe(true)
    }
  })

  it('recusa menos de 3 jogadores', () => {
    expect(() => podSizes(2)).toThrow()
  })
})

function addPods(history: OpponentHistory, pods: string[][]) {
  for (const pod of pods) for (const a of pod) for (const b of pod) {
    if (a === b) continue
    const m = history.get(a) ?? new Map()
    m.set(b, (m.get(b) ?? 0) + 1)
    history.set(a, m)
  }
}

function repeats(history: OpponentHistory, pods: string[][]) {
  let count = 0
  for (const pod of pods) for (let i = 0; i < pod.length; i++) for (let j = i + 1; j < pod.length; j++) {
    count += history.get(pod[i]!)?.get(pod[j]!) ?? 0
  }
  return count
}

describe('pairSwiss', () => {
  const ids = Array.from({ length: 16 }, (_, i) => `p${i + 1}`)

  it('evita reencontros na segunda rodada (16 jogadores)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rng = seededRng(seed)
      const history: OpponentHistory = new Map()
      const points = new Map(ids.map(id => [id, 0]))
      const r1 = pairSwiss({ rankedIds: ids, points, history, rng })
      addPods(history, r1)
      r1.forEach(pod => points.set(pod[0]!, 5)) // um vencedor por mesa
      const ranked = [...ids].sort((a, b) => points.get(b)! - points.get(a)!)
      const r2 = pairSwiss({ rankedIds: ranked, points, history, rng })
      expect(repeats(history, r2)).toBe(0)
      expect(r2.flat().sort()).toEqual([...ids].sort())
    }
  })

  it('coloca as mesas de 3 por último', () => {
    const players = ids.slice(0, 10)
    const pods = pairSwiss({ rankedIds: players, points: new Map(), history: new Map(), rng: seededRng(1) })
    expect(pods.map(p => p.length)).toEqual([4, 3, 3])
  })
})

describe('assignSeats', () => {
  it('dá o primeiro assento a quem mais jogou por último', () => {
    const history = new Map([['a', [0]], ['b', [1]], ['c', [0.5]], ['d', [0.33]]])
    expect(assignSeats(['a', 'b', 'c', 'd'], history, seededRng(3))).toEqual(['b', 'c', 'd', 'a'])
  })
})

describe('mesas de 3 ficam embaixo', () => {
  it('ninguém numa mesa de 3 tem mais pontos que a faixa dos últimos colocados', () => {
    const rng = seededRng(2024)
    let checked = 0
    for (let trial = 0; trial < 300; trial++) {
      const n = 6 + Math.floor(rng() * 18)
      const sizes = podSizes(n)
      const threeSeats = sizes.filter(s => s === 3).length * 3
      if (!threeSeats || sizes.includes(5)) continue
      // Pontuações típicas de suíço 5/1/0 após algumas rodadas.
      const ids = Array.from({ length: n }, (_, i) => `p${i}`)
      const points = new Map(ids.map(id => [id, [0, 0, 1, 5, 5, 6, 10, 11, 15][Math.floor(rng() * 9)]!]))
      const ranked = [...ids].sort((a, b) => points.get(b)! - points.get(a)!)
      const bottomMax = points.get(ranked[n - threeSeats]!)!
      const pods = pairSwiss({ rankedIds: ranked, points, history: new Map(), rng, sizes, avoidRematches: false })
      for (const pod of pods.filter(p => p.length === 3)) {
        for (const id of pod) expect(points.get(id)!).toBeLessThanOrEqual(bottomMax)
      }
      expect(pods.map(p => p.length)).toEqual(sizes)
      checked++
    }
    expect(checked).toBeGreaterThan(100)
  })
})
