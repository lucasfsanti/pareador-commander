import { describe, expect, it } from 'vitest'
import { assignSeats, compareLevels, pairSwiss, podSizes, type OpponentHistory } from '../app/domain/pods'
import { seededRng } from '@countergamehouse/libs/evento/random'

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
  }, 60_000)
})

describe('mesas em ordem de pontuação', () => {
  it('mesa de número menor nunca tem jogador com menos pontos que alguém de uma mesa de número maior', () => {
    const rng = seededRng(77)
    for (let trial = 0; trial < 300; trial++) {
      const n = 6 + Math.floor(rng() * 26)
      const sizes = podSizes(n)
      if (sizes.includes(5)) continue
      const ids = Array.from({ length: n }, (_, i) => `p${i}`)
      const points = new Map(ids.map(id => [id, [0, 0, 1, 2, 5, 5, 6, 7, 10, 11, 15, 20][Math.floor(rng() * 12)]!]))
      const ranked = [...ids].sort((a, b) => points.get(b)! - points.get(a)!)
      const pods = pairSwiss({ rankedIds: ranked, points, history: new Map(), rng, sizes, avoidRematches: false })
      for (let t = 0; t + 1 < pods.length; t++) {
        const lowestHere = Math.min(...pods[t]!.map(id => points.get(id)!))
        const highestBelow = Math.max(...pods.slice(t + 1).flat().map(id => points.get(id)!))
        expect(lowestHere, `mesa ${t + 1} × mesas abaixo (n=${n})`).toBeGreaterThanOrEqual(highestBelow)
      }
    }
  }, 60_000)
})

describe('numeração das mesas com reencontros', () => {
  it('mesa de cima sempre tem os jogadores de mais pontos, comparando do melhor para o pior', () => {
    const rng = seededRng(99)
    for (let trial = 0; trial < 200; trial++) {
      const n = 7 + Math.floor(rng() * 20)
      const sizes = podSizes(n)
      if (sizes.includes(5)) continue
      const ids = Array.from({ length: n }, (_, i) => `p${i}`)
      const points = new Map(ids.map(id => [id, [0, 1, 5, 6, 10, 11, 15][Math.floor(rng() * 7)]!]))
      const ranked = [...ids].sort((a, b) => points.get(b)! - points.get(a)!)
      // Histórico aleatório: força alguns jogadores a "descer" para evitar reencontro.
      const history: OpponentHistory = new Map()
      for (let k = 0; k < n; k++) {
        const a = ids[Math.floor(rng() * n)]!
        const b = ids[Math.floor(rng() * n)]!
        if (a === b) continue
        for (const [x, y] of [[a, b], [b, a]] as const) {
          if (!history.has(x)) history.set(x, new Map())
          history.get(x)!.set(y, 1)
        }
      }
      const pods = pairSwiss({ rankedIds: ranked, points, history, rng, sizes })
      const levels = pods.map(p => p.map(id => points.get(id)!).sort((a, b) => b - a))
      for (let t = 0; t + 1 < levels.length; t++) {
        // A mesa de cima tem o melhor jogador com pelo menos os pontos do melhor da de baixo (e assim por diante).
        expect(compareLevels(levels[t]!, levels[t + 1]!), `mesa ${t + 1}: ${levels[t]} × ${levels[t + 1]}`).toBeLessThanOrEqual(0)
      }
      // Mesas de 4 antes das de 3.
      expect(pods.map(p => p.length)).toEqual(sizes)
    }
  }, 60_000)
})

describe('regras das mesas acima de evitar reencontros', () => {
  it('líderes ficam na mesa 1 (de 4) mesmo repetindo oponentes; a mesa de 3 fica por último', () => {
    // A e E (5 pts) já jogaram com B, C, D e F. Evitar reencontro pediria {A, E, G} numa mesa de 3,
    // mas mesas de 4 vêm primeiro e os líderes ficam em cima: A e E vão para a mesa 1, de 4.
    const ids = ['A', 'B', 'C', 'D', 'E', 'F', 'G']
    const points = new Map(ids.map(id => [id, id === 'A' || id === 'E' ? 5 : 0]))
    const history: OpponentHistory = new Map(ids.map(id => [id, new Map<string, number>()]))
    for (const leader of ['A', 'E']) {
      for (const other of ['B', 'C', 'D', 'F']) {
        history.get(leader)!.set(other, 1)
        history.get(other)!.set(leader, 1)
      }
    }
    const ranked = ['A', 'E', 'B', 'C', 'D', 'F', 'G']
    for (const seed of [1, 2, 3, 4, 5]) {
      const pods = pairSwiss({ rankedIds: ranked, points, history, rng: seededRng(seed), sizes: [4, 3] })
      expect(pods.map(p => p.length)).toEqual([4, 3])
      expect(pods[0]).toEqual(expect.arrayContaining(['A', 'E', 'G']))
    }
  })

  it('jogadores espalhados para evitar reencontro seguem a classificação (melhor em cima)', () => {
    // 12 jogadores, 3 mesas de 4: líderes L1..L4 (5 pts); o grupo de 1 ponto (M1..M4, nessa ordem
    // de desempate) já jogou junto; Z1..Z4 têm 0. Com limite 3, nenhum líder pode descer (5 − 1 = 4):
    // os M se espalham pelas mesas 2 e 3, os melhores em cima.
    const ids = ['L1', 'L2', 'L3', 'L4', 'M1', 'M2', 'M3', 'M4', 'Z1', 'Z2', 'Z3', 'Z4']
    const points = new Map(ids.map(id => [id, id.startsWith('L') ? 5 : id.startsWith('M') ? 1 : 0]))
    const history: OpponentHistory = new Map(ids.map(id => [id, new Map<string, number>()]))
    const ms = ['M1', 'M2', 'M3', 'M4']
    for (const a of ms) for (const b of ms) if (a !== b) history.get(a)!.set(b, 1)
    for (const seed of [1, 2, 3, 4, 5]) {
      const pods = pairSwiss({ rankedIds: ids, points, history, rng: seededRng(seed), sizes: [4, 4, 4], maxPairDownGap: 3 })
      expect([...pods[0]!].sort()).toEqual(['L1', 'L2', 'L3', 'L4'])
      const tableOf = (id: string) => pods.findIndex(p => p.includes(id))
      expect(tableOf('M1')).toBeLessThanOrEqual(tableOf('M2'))
      expect(tableOf('M2')).toBeLessThanOrEqual(tableOf('M3'))
      expect(tableOf('M3')).toBeLessThanOrEqual(tableOf('M4'))
    }
    // Com limite 6, o pior líder (L4) desce e o melhor M (M1) sobe: menos reencontros entre os M.
    for (const seed of [1, 2, 3, 4, 5]) {
      const pods = pairSwiss({ rankedIds: ids, points, history, rng: seededRng(seed), sizes: [4, 4, 4], maxPairDownGap: 6 })
      expect([...pods[0]!].sort()).toEqual(['L1', 'L2', 'L3', 'M1'])
      expect(pods[1]).toContain('L4')
    }
  })

  it('compareLevels: melhor jogador primeiro, depois o segundo melhor...', () => {
    expect(compareLevels([5, 5, 0], [0, 0, 0, 0])).toBeLessThan(0)
    expect(compareLevels([5, 0, 0, 0], [5, 5, 0])).toBeGreaterThan(0)
    expect(compareLevels([1, 0, 0, 0], [1, 0, 0])).toBe(0) // empate: a mesa de 4 fica em cima (desempate do pareamento)
  })
})

describe('pair-down com limite de pontos', () => {
  /** Mesas de 4, classificação na ordem dada; `jogaram` = pares que já dividiram mesa. */
  function parear(jogadores: [string, number][], jogaram: [string, string][], maxPairDownGap: number, seed = 1) {
    const ids = jogadores.map(([id]) => id)
    const points = new Map(jogadores)
    const history: OpponentHistory = new Map(ids.map(id => [id, new Map<string, number>()]))
    for (const [a, b] of jogaram) {
      history.get(a)!.set(b, 1)
      history.get(b)!.set(a, 1)
    }
    return pairSwiss({ rankedIds: ids, points, history, rng: seededRng(seed), sizes: ids.map(() => 4).slice(0, ids.length / 4), maxPairDownGap })
  }
  const sorted = (pod: string[]) => [...pod].sort()

  it('4º com 11 pts que já enfrentou alguém da mesa 1 desce se o melhor da mesa 2 tem 5 (diferença 6 = limite)', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const [mesa1, mesa2] = parear(
        [['A', 11], ['B', 11], ['C', 11], ['D', 11], ['E', 5], ['F', 1], ['G', 0], ['H', 0]],
        [['D', 'A']], 6, seed,
      )
      // D (o pior dos líderes por desempate) desce; E (5) sobe no lugar dele.
      expect(sorted(mesa1!)).toEqual(['A', 'B', 'C', 'E'])
      expect(sorted(mesa2!)).toEqual(['D', 'F', 'G', 'H'])
    }
  })

  it('não desce se o melhor da mesa 2 tem 4 (diferença 7 > 6): repete o oponente', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const [mesa1] = parear(
        [['A', 11], ['B', 11], ['C', 11], ['D', 11], ['E', 4], ['F', 1], ['G', 0], ['H', 0]],
        [['D', 'A']], 6, seed,
      )
      expect(sorted(mesa1!)).toEqual(['A', 'B', 'C', 'D'])
    }
  })

  it('quem desce cabe no limite, mas quem subiria não: não desce', () => {
    // O melhor da mesa 2 (E, 5 pts) já enfrentou A e B, então não pode subir sem reencontro.
    // O próximo candidato, F (3 pts), teria diferença 11 − 3 = 8 > 6 para o líder que desceria.
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const [mesa1, mesa2] = parear(
        [['A', 11], ['B', 11], ['C', 11], ['D', 11], ['E', 5], ['F', 3], ['G', 1], ['H', 0]],
        [['D', 'A'], ['E', 'A'], ['E', 'B']], 6, seed,
      )
      expect(sorted(mesa1!)).toEqual(['A', 'B', 'C', 'D'])
      expect(sorted(mesa2!)).toEqual(['E', 'F', 'G', 'H'])
    }
  })

  it('quem sobe dentro do limite (outro de 5 pts livre) permite a descida', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const [mesa1, mesa2] = parear(
        [['A', 11], ['B', 11], ['C', 11], ['D', 11], ['E', 5], ['F', 5], ['G', 1], ['H', 0]],
        [['D', 'A'], ['E', 'A'], ['E', 'B']], 6, seed,
      )
      expect(sorted(mesa1!)).toEqual(['A', 'B', 'C', 'F'])
      expect(mesa2).toContain('D')
    }
  })

  it('sem necessidade (nenhum reencontro), ninguém desce', () => {
    const [mesa1] = parear([['A', 11], ['B', 11], ['C', 11], ['D', 11], ['E', 10], ['F', 1], ['G', 0], ['H', 0]], [], 6)
    expect(sorted(mesa1!)).toEqual(['A', 'B', 'C', 'D'])
  })

  it('o limite vale para todos os grupos, não só os líderes', () => {
    // M1..M4 (6 pts) já jogaram juntos; abaixo deles só há jogadores de 0 (diferença 6).
    const jogadores: [string, number][] = [['L1', 15], ['L2', 15], ['L3', 15], ['L4', 15], ['M1', 6], ['M2', 6], ['M3', 6], ['M4', 6], ['Z1', 0], ['Z2', 0], ['Z3', 0], ['Z4', 0]]
    const ms = ['M1', 'M2', 'M3', 'M4']
    const jogaram = ms.flatMap(a => ms.filter(b => a < b).map(b => [a, b] as [string, string]))
    // Limite 6: os M podem se espalhar entre os de 0.
    const soltos = parear(jogadores, jogaram, 6)
    expect(soltos[1]!.filter(id => ms.includes(id)).length).toBeLessThan(4)
    // Limite 5: não podem (6 − 0 = 6 > 5): os quatro M repetem a mesa 2.
    const presos = parear(jogadores, jogaram, 5)
    expect(sorted(presos[1]!)).toEqual(ms)
  })
})
