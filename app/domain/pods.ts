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

function podCost(pod: string[], history: OpponentHistory, points: Map<string, number>, repeatWeight = REPEAT_WEIGHT): number {
  let cost = 0
  for (let i = 0; i < pod.length; i++) {
    for (let j = i + 1; j < pod.length; j++) {
      const a = pod[i]!
      const b = pod[j]!
      cost += repeatWeight * timesPaired(history, a, b)
      cost += Math.abs((points.get(a) ?? 0) - (points.get(b) ?? 0))
    }
  }
  return cost
}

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

/**
 * Pareamento suíço em mesas: agrupa jogadores com pontuação próxima e
 * minimiza reencontros. Começa fatiando a classificação em mesas e depois
 * faz trocas entre mesas enquanto o custo total diminuir
 * (custo = reencontros × 1000 + diferença de pontos dentro da mesa).
 */
export function pairSwiss({ rankedIds, points, history, rng = Math.random, sizes = podSizes(rankedIds.length), avoidRematches = true }: SwissPairingInput): string[][] {
  const weight = avoidRematches ? REPEAT_WEIGHT : 0
  const pods: string[][] = []
  let cursor = 0
  for (const size of sizes) {
    pods.push(rankedIds.slice(cursor, cursor + size))
    cursor += size
  }

  const costs = pods.map(p => podCost(p, history, points, weight))
  const maxPasses = 50
  for (let pass = 0; pass < maxPasses; pass++) {
    let improved = false
    // Percorre pares de mesas em ordem aleatória para não viciar o resultado.
    const order = shuffle(pods.map((_, i) => i), rng)
    for (const i of order) {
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
            const newA = podCost(podA, history, points, weight)
            const newB = podCost(podB, history, points, weight)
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
    if (!improved) break
  }

  // Mesas com mais pontos primeiro (mesa 1 = mesa de cima); mesas de 3 no fim.
  const avg = (pod: string[]) => pod.reduce((s, id) => s + (points.get(id) ?? 0), 0) / pod.length
  return pods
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
