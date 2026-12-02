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

/**
 * Pesos do custo do pareamento, em ordem de prioridade (cada um domina com
 * folga todos os seguintes):
 * 1. ORDEM: líderes (maior pontuação) fora dos primeiros lugares, ou uma mesa
 *    com jogadores piores que os da mesa de baixo (na prática, proibido);
 * 2. REENCONTRO: cada par de jogadores que já dividiu mesa;
 * 3. CLASSIFICAÇÃO: (posições na classificação fora da faixa da mesa)², para
 *    que, ao espalhar jogadores, os melhores por desempate fiquem mais acima.
 */
const ORDER_WEIGHT = 1e12
const REPEAT_WEIGHT = 1e7
const RANK_WEIGHT = 100

export interface SwissPairingInput {
  /** Jogadores a parear, já ordenados pela classificação atual (melhor primeiro, com desempates). */
  rankedIds: string[]
  points: Map<string, number>
  history: OpponentHistory
  rng?: Rng
  /** Tamanhos das mesas, de cima para baixo (padrão: `podSizes`, mesas de 4 antes das de 3). */
  sizes?: number[]
  /** Penalizar reencontros (padrão: sim). */
  avoidRematches?: boolean
}

/**
 * Qual mesa é a de cima: compara os pontos dos jogadores do maior para o menor
 * (o melhor de cada mesa, depois o segundo melhor...). Negativo ou zero = `a`
 * pode ficar acima de `b`; positivo = `a` tem jogadores piores (quanto pior,
 * maior o número).
 */
export function compareLevels(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return b[i]! - a[i]!
  }
  return 0
}

interface Objective {
  /** Custo de uma mesa na posição `slot` (0 = mesa 1). */
  pod: (pod: number[], slot: number) => number
  /** Pontos da mesa do maior para o menor (o "nível" da mesa). */
  level: (pod: number[]) => number[]
  /** Penalidade se a mesa de cima (nível `upper`) tiver jogadores piores que a de baixo. */
  order: (upper: number[], lower: number[]) => number
  /** Pontos de cada jogador (índice = posição na classificação). */
  pts: Float64Array
}

/** Estado da busca: mesas, custo de cada uma, nível de cada uma e penalidade entre vizinhas. */
interface State {
  pods: number[][]
  costs: number[]
  levels: number[][]
  /** `adj[s]` = penalidade de ordem entre a mesa `s` e a `s + 1`. */
  adj: number[]
}

function makeState(pods: number[][], objective: Objective): State {
  const costs = pods.map((pod, slot) => objective.pod(pod, slot))
  const levels = pods.map(objective.level)
  const adj = levels.slice(0, -1).map((level, s) => objective.order(level, levels[s + 1]!))
  return { pods, costs, levels, adj }
}

function cloneState(st: State): State {
  return { pods: st.pods.map(p => [...p]), costs: [...st.costs], levels: st.levels.map(l => [...l]), adj: [...st.adj] }
}

function totalCost(st: State): number {
  let total = 0
  for (const c of st.costs) total += c
  for (const a of st.adj) total += a
  return total
}

/**
 * Tenta trocar o jogador `x` da mesa `i` com o `y` da mesa `j`; mantém a troca
 * se o custo total diminuir (ou sempre, com `force`). Retorna se trocou.
 */
function trySwap(st: State, objective: Objective, i: number, j: number, x: number, y: number, force = false): boolean {
  const podA = st.pods[i]!
  const podB = st.pods[j]!
  const a = podA[x]!
  const b = podB[y]!
  podA[x] = b
  podB[y] = a
  const newA = objective.pod(podA, i)
  const newB = objective.pod(podB, j)
  let delta = newA + newB - st.costs[i]! - st.costs[j]!
  // Trocar dois jogadores com a mesma pontuação não muda o nível das mesas.
  const samePoints = objective.pts[a] === objective.pts[b]
  let levelA: number[] | undefined
  let levelB: number[] | undefined
  const touched: number[] = []
  const newAdj: number[] = []
  if (!samePoints) {
    levelA = objective.level(podA)
    levelB = objective.level(podB)
    const levelAt = (s: number) => (s === i ? levelA! : s === j ? levelB! : st.levels[s]!)
    for (const s of [i - 1, i, j - 1, j]) {
      if (s < 0 || s + 1 >= st.pods.length || touched.includes(s)) continue
      touched.push(s)
      const value = objective.order(levelAt(s), levelAt(s + 1))
      newAdj.push(value)
      delta += value - st.adj[s]!
    }
  }
  if (force || delta < 0) {
    st.costs[i] = newA
    st.costs[j] = newB
    if (levelA && levelB) {
      st.levels[i] = levelA
      st.levels[j] = levelB
      touched.forEach((s, k) => { st.adj[s] = newAdj[k]! })
    }
    return true
  }
  podA[x] = a
  podB[y] = b
  return false
}

/** Troca pares de jogadores entre mesas enquanto o custo total diminuir. */
function localSearch(st: State, objective: Objective, rng: Rng) {
  for (let pass = 0; pass < 50; pass++) {
    let improved = false
    // Percorre as mesas em ordem aleatória para não viciar o resultado.
    for (const i of shuffle(st.pods.map((_, k) => k), rng)) {
      for (let j = 0; j < st.pods.length; j++) {
        if (i === j) continue
        for (let x = 0; x < st.pods[i]!.length; x++) {
          for (let y = 0; y < st.pods[j]!.length; y++) {
            if (trySwap(st, objective, i, j, x, y)) improved = true
          }
        }
      }
    }
    if (!improved) return
  }
}

/**
 * Pareamento suíço em mesas. As mesas são posições fixas de cima para baixo
 * (as de 4 antes das de 3). Ponto de partida: preencher as mesas pela
 * classificação. Depois, trocas de jogadores entre mesas reduzem o custo, com
 * prioridades (ver os pesos acima):
 * 1. os líderes (maior pontuação) ocupam os primeiros lugares — mesmo que
 *    isso repita oponentes — e a mesa de cima nunca tem jogadores piores que a
 *    de baixo (comparando do melhor para o pior jogador de cada mesa);
 * 2. evitar reencontros — entre jogadores do mesmo nível, espalha quem já se
 *    enfrentou;
 * 3. seguir a classificação (com desempates): quem precisa sair da sua mesa
 *    "natural" se move o mínimo, e os melhores ficam mais acima.
 *
 * Como algumas correções exigem mover 3 ou mais jogadores de uma vez, a busca
 * é iterada: a melhor solução é perturbada com trocas aleatórias e otimizada
 * de novo, até várias tentativas seguidas sem melhora (só aceita melhora estrita).
 */
export function pairSwiss({ rankedIds, points, history, rng = Math.random, sizes = podSizes(rankedIds.length), avoidRematches = true }: SwissPairingInput): string[][] {
  const n = rankedIds.length
  const weight = avoidRematches ? REPEAT_WEIGHT : 0
  // Índices numéricos (= posição na classificação) + matriz de reencontros: o custo é avaliado milhões de vezes.
  const pts = Float64Array.from(rankedIds, id => points.get(id) ?? 0)
  const repeats = new Uint16Array(n * n)
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) repeats[a * n + b] = a === b ? 0 : timesPaired(history, rankedIds[a]!, rankedIds[b]!)
  }
  // Faixa "natural" de cada mesa na classificação.
  const starts: number[] = []
  for (let s = 0, acc = 0; s < sizes.length; acc += sizes[s]!, s++) starts.push(acc)
  // Líderes = maior pontuação; quantos cabem em cada mesa preenchendo de cima para baixo.
  const top = n ? pts[0]! : 0
  let leaderCount = 0
  while (leaderCount < n && pts[leaderCount] === top) leaderCount++
  const leadersAt = sizes.map((size, s) => Math.max(0, Math.min(size, leaderCount - starts[s]!)))

  const objective: Objective = {
    pts,
    level: pod => pod.map(i => pts[i]!).sort((a, b) => b - a),
    pod: (pod, slot) => {
      const first = starts[slot]!
      const last = first + sizes[slot]! - 1
      let leaders = 0
      let c = 0
      for (let i = 0; i < pod.length; i++) {
        const a = pod[i]!
        if (pts[a] === top) leaders++
        const off = a < first ? first - a : a > last ? a - last : 0
        c += RANK_WEIGHT * off * off
        for (let j = i + 1; j < pod.length; j++) {
          const b = pod[j]!
          c += weight * repeats[a * n + b]!
        }
      }
      return c + ORDER_WEIGHT * Math.abs(leaders - leadersAt[slot]!)
    },
    order: (upper, lower) => {
      const worse = compareLevels(upper, lower)
      return worse > 0 ? ORDER_WEIGHT * worse : 0
    },
  }

  // Ponto de partida: mesas preenchidas pela classificação (já cumpre a ordem das mesas).
  let st = makeState(sizes.map((size, s) => Array.from({ length: size }, (_, k) => starts[s]! + k)), objective)
  localSearch(st, objective, rng)

  if (st.pods.length > 1) {
    let best = cloneState(st)
    let bestTotal = totalCost(best)
    const maxStale = 60
    // Custo zero = mesas pela classificação, sem reencontro: não há o que melhorar.
    for (let it = 0, stale = 0; it < 400 && stale < maxStale && bestTotal > 0; it++) {
      st = cloneState(best)
      const kicks = 2 + Math.floor(rng() * 2)
      for (let k = 0; k < kicks; k++) {
        const i = Math.floor(rng() * st.pods.length)
        const j = (i + 1 + Math.floor(rng() * (st.pods.length - 1))) % st.pods.length
        trySwap(st, objective, i, j, Math.floor(rng() * st.pods[i]!.length), Math.floor(rng() * st.pods[j]!.length), true)
      }
      localSearch(st, objective, rng)
      const total = totalCost(st)
      if (total < bestTotal) {
        best = st
        bestTotal = total
        stale = 0
      }
      else stale++
    }
    st = best
  }

  // Mesa 1 = posição 0: as posições já seguem a ordem das mesas (e as de 4 vêm antes das de 3).
  return st.pods.map(pod => pod.map(i => rankedIds[i]!))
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
