import { shuffle } from './random'
import type { IncompletePods, Rng } from './types'

/**
 * Tamanhos das mesas para `n` jogadores: o máximo possível de mesas de 4,
 * completando com mesas de 3 (sem byes). As mesas de 3 ficam no fim (mesas
 * mais baixas). Casos sem solução com 3/4: 5 jogadores → uma mesa de 5.
 */
export function podSizes(n: number): number[] {
  if (n < 3) throw new Error('São necessários pelo menos 3 jogadores ativos para formar uma mesa.')
  if (n === 5) return [5]
  const remainder = n % 4
  const threes = remainder === 0 ? 0 : 4 - remainder
  const fours = (n - threes * 3) / 4
  return [...Array(fours).fill(4), ...Array(threes).fill(3)]
}

/**
 * Plano de mesas conforme a regra para jogadores excedentes:
 * - `threes`: mesas de 3 completam (ver `podSizes`);
 * - `byes`: só mesas de 4 e o excedente (1 a 3 jogadores) recebe bye.
 *   Com menos de 4 jogadores ativos, cai para uma mesa única.
 */
export function podPlan(n: number, mode: IncompletePods): { sizes: number[]; byes: number } {
  if (mode === 'byes' && n >= 4) {
    return { sizes: Array(Math.floor(n / 4)).fill(4), byes: n % 4 }
  }
  return { sizes: podSizes(n), byes: 0 }
}

/** Quantas vezes cada par de jogadores já dividiu mesa. */
export type OpponentHistory = Map<string, Map<string, number>>

export function timesPaired(history: OpponentHistory, a: string, b: string): number {
  return history.get(a)?.get(b) ?? 0
}

const REPEAT_WEIGHT = 1000

export interface SwissPairingInput {
  /** Jogadores a parear, já ordenados pela classificação atual (melhor primeiro). */
  rankedIds: string[]
  points: Map<string, number>
  history: OpponentHistory
  rng?: Rng
  /** Tamanhos das mesas (padrão: `podSizes`). */
  sizes?: number[]
  /** Penalizar reencontros (padrão: sim). */
  avoidRematches?: boolean
}

type CostFn = (pod: number[]) => number

function totalCost(costs: number[]): number {
  return costs.reduce((a, b) => a + b, 0)
}

/** Troca pares de jogadores entre mesas enquanto o custo total diminuir. */
function localSearch(pods: number[][], costs: number[], cost: CostFn, rng: Rng) {
  for (let pass = 0; pass < 50; pass++) {
    let improved = false
    // Percorre as mesas em ordem aleatória para não viciar o resultado.
    for (const i of shuffle(pods.map((_, k) => k), rng)) {
      for (let j = 0; j < pods.length; j++) {
        if (i === j) continue
        const podA = pods[i]!
        const podB = pods[j]!
        for (let x = 0; x < podA.length; x++) {
          for (let y = 0; y < podB.length; y++) {
            const a = podA[x]!
            const b = podB[y]!
            podA[x] = b
            podB[y] = a
            const newA = cost(podA)
            const newB = cost(podB)
            if (newA + newB < costs[i]! + costs[j]!) {
              costs[i] = newA
              costs[j] = newB
              improved = true
            }
            else {
              podA[x] = a
              podB[y] = b
            }
          }
        }
      }
    }
    if (!improved) return
  }
}

/**
 * Pareamento suíço em mesas: agrupa jogadores com pontuação próxima e
 * minimiza reencontros (custo = reencontros × 1000 + diferença de pontos
 * dentro de cada mesa).
 *
 * 1. Monta as mesas de cima para baixo (gulosa), puxando para baixo quem
 *    já enfrentou os jogadores da mesa.
 * 2. Refina com busca local por trocas de 2 jogadores entre mesas.
 * 3. Como algumas correções exigem mover 3 ou mais jogadores de uma vez
 *    (toda troca simples criaria um reencontro), a busca é iterada: a
 *    melhor solução é perturbada com trocas aleatórias e otimizada de
 *    novo, até várias tentativas seguidas sem melhora. Só troca a
 *    solução por uma estritamente melhor, então nunca piora a etapa 1 e,
 *    entre opções equivalentes, mantém a ordem da classificação.
 */
export function pairSwiss({ rankedIds, points, history, rng = Math.random, sizes = podSizes(rankedIds.length), avoidRematches = true }: SwissPairingInput): string[][] {
  const n = rankedIds.length
  const weight = avoidRematches ? REPEAT_WEIGHT : 0
  // Índices numéricos + matriz de reencontros: o custo é avaliado milhões de vezes.
  const pts = Float64Array.from(rankedIds, id => points.get(id) ?? 0)
  const repeats = new Uint16Array(n * n)
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) repeats[a * n + b] = a === b ? 0 : timesPaired(history, rankedIds[a]!, rankedIds[b]!)
  }
  const cost: CostFn = (pod) => {
    let c = 0
    for (let i = 0; i < pod.length; i++) {
      const a = pod[i]!
      for (let j = i + 1; j < pod.length; j++) {
        const b = pod[j]!
        c += weight * repeats[a * n + b]! + Math.abs(pts[a]! - pts[b]!)
      }
    }
    return c
  }

  // Construção gulosa de cima para baixo, como no suíço feito à mão: cada
  // mesa começa pelo melhor colocado ainda livre e é completada com quem
  // aumenta menos o custo (sem reencontro, pontos mais próximos; empate →
  // melhor colocado). Índices já estão em ordem de classificação.
  let pods: number[][] = []
  const free = Array.from({ length: n }, (_, i) => i)
  for (const size of sizes) {
    const pod = [free.shift()!]
    while (pod.length < size) {
      let bestIndex = 0
      let bestIncrement = Infinity
      for (let k = 0; k < free.length; k++) {
        const candidate = free[k]!
        let increment = 0
        for (const member of pod) increment += weight * repeats[member * n + candidate]! + Math.abs(pts[member]! - pts[candidate]!)
        if (increment < bestIncrement) {
          bestIncrement = increment
          bestIndex = k
        }
      }
      pod.push(free.splice(bestIndex, 1)[0]!)
    }
    pods.push(pod)
  }
  let costs = pods.map(cost)
  localSearch(pods, costs, cost, rng)

  if (pods.length > 1) {
    let best = pods.map(p => [...p])
    let bestCosts = [...costs]
    let bestTotal = totalCost(bestCosts)
    const maxStale = 60
    for (let it = 0, stale = 0; it < 400 && stale < maxStale && bestTotal > 0; it++) {
      pods = best.map(p => [...p])
      costs = [...bestCosts]
      const kicks = 2 + Math.floor(rng() * 2)
      for (let k = 0; k < kicks; k++) {
        const i = Math.floor(rng() * pods.length)
        const j = (i + 1 + Math.floor(rng() * (pods.length - 1))) % pods.length
        const x = Math.floor(rng() * pods[i]!.length)
        const y = Math.floor(rng() * pods[j]!.length)
        ;[pods[i]![x], pods[j]![y]] = [pods[j]![y]!, pods[i]![x]!]
        costs[i] = cost(pods[i]!)
        costs[j] = cost(pods[j]!)
      }
      localSearch(pods, costs, cost, rng)
      const total = totalCost(costs)
      // Só aceita melhora estrita: entre soluções de mesmo custo vale a
      // montada pela classificação (quem sobe de mesa é o melhor colocado).
      if (total < bestTotal) {
        best = pods
        bestCosts = costs
        bestTotal = total
        stale = 0
      }
      else stale++
    }
    pods = best
  }

  const result = pods.map(pod => pod.map(i => rankedIds[i]!))
  // Mesas com mais pontos primeiro (mesa 1 = mesa de cima); mesas de 3 no fim.
  const avg = (pod: string[]) => pod.reduce((s, id) => s + (points.get(id) ?? 0), 0) / pod.length
  return result
    .map((pod, index) => ({ pod, index }))
    .sort((a, b) => (b.pod.length - a.pod.length) || (avg(b.pod) - avg(a.pod)) || (a.index - b.index))
    .map(p => p.pod)
}

/**
 * Escolhe quem recebe bye: primeiro quem ainda não recebeu nenhum, depois
 * os piores colocados (`rankedIds` vem do melhor para o pior).
 */
export function pickByes(rankedIds: string[], count: number, byesReceived: Map<string, number>): string[] {
  if (count <= 0) return []
  return rankedIds
    .map((id, rank) => ({ id, rank, byes: byesReceived.get(id) ?? 0 }))
    .sort((a, b) => (a.byes - b.byes) || (b.rank - a.rank))
    .slice(0, count)
    .map(p => p.id)
}

/**
 * Posição normalizada de assento: 0 = jogou primeiro, 1 = jogou por último.
 */
export function normalizedSeat(seatIndex: number, podSize: number): number {
  return podSize <= 1 ? 0 : seatIndex / (podSize - 1)
}

/**
 * Ordem de assento equilibrada: quem jogou mais vezes nas últimas posições
 * ganha prioridade para jogar primeiro. Sem histórico → 0,5 (neutro).
 * Empates são sorteados.
 */
export function assignSeats(podIds: string[], seatHistory: Map<string, number[]>, rng: Rng = Math.random): string[] {
  const average = (id: string) => {
    const seats = seatHistory.get(id)
    if (!seats || seats.length === 0) return 0.5
    return seats.reduce((s, v) => s + v, 0) / seats.length
  }
  return shuffle(podIds, rng)
    .map(id => ({ id, avg: average(id) }))
    .sort((a, b) => b.avg - a.avg)
    .map(p => p.id)
}

/** Sugestão de rodadas suíças para o número de jogadores (mesas de 4). */
export function suggestedSwissRounds(playerCount: number): number {
  if (playerCount <= 8) return 3
  if (playerCount <= 16) return 4
  if (playerCount <= 32) return 5
  if (playerCount <= 64) return 6
  return 7
}
