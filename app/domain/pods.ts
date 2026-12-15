import { shuffle } from '@countergamehouse/libs/evento/random'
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
  /**
   * Pair-down: maior diferença de pontos permitida entre um jogador que fica
   * numa mesa abaixo e outro que fica numa mesa acima dele (padrão: sem limite).
   */
  maxPairDownGap?: number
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

/**
 * Custo de um pareamento, comparado em ordem (cada posição só desempata a anterior):
 * - [0] REGRAS: mesa de cima com jogadores piores que a de baixo, ou pair-down
 *   acima do limite (na prática, proibido);
 * - [1] REENCONTROS: pares de jogadores que já dividiram mesa;
 * - [2 + g] DESLOCAMENTO do grupo de pontuação `g` (0 = mais pontos):
 *   Σ (posições na classificação fora da faixa da mesa)². Como vem grupo a
 *   grupo, os de mais pontos só se movem se não houver outra saída; e, dentro
 *   do grupo, o quadrado faz quem se move ser o pior por desempate.
 */
type Cost = Float64Array

function compareCost(a: Cost, b: Cost): number {
  for (let k = 0; k < a.length; k++) {
    if (a[k] !== b[k]) return a[k]! - b[k]!
  }
  return 0
}

interface Objective {
  /** Escreve em `out` o custo de uma mesa na posição `slot` (0 = mesa 1); a posição [0] fica zerada. */
  podInto: (pod: number[], slot: number, out: Cost) => void
  /** Largura do vetor de custo. */
  width: number
  /** Penalidade de ordem entre duas mesas vizinhas, dados os níveis (pontos do maior para o menor). */
  order: (upper: number[], lower: number[]) => number
  /** Penalidade de pair-down na divisa entre mesas: maior pontuação abaixo − menor acima. */
  gap: (minAbove: number, maxBelow: number) => number
  /** Pontos de cada jogador (índice = posição na classificação). */
  pts: Float64Array
}

/**
 * Estado da busca. Além das mesas e dos custos, guarda o nível (pontos do maior
 * para o menor) de cada mesa e as penalidades de regra em cada divisa, para
 * avaliar uma troca olhando só as mesas e divisas que ela afeta.
 */
interface State {
  pods: number[][]
  costs: Cost[]
  levels: number[][]
  /** `orderPen[s]`: ordem entre as mesas `s` e `s + 1`. */
  orderPen: Float64Array
  /** `gapPen[s]`: pair-down acima do limite na divisa entre `s` e `s + 1`. */
  gapPen: Float64Array
  /** Menor pontuação das mesas 0..s. */
  prefixMin: Float64Array
  /** Maior pontuação das mesas s..fim (`suffixMax[T]` = −∞). */
  suffixMax: Float64Array
  total: Cost
}

const lowest = (level: number[]) => level[level.length - 1] ?? Infinity
const highest = (level: number[]) => level[0] ?? -Infinity

function refreshBounds(st: State) {
  const t = st.levels.length
  let min = Infinity
  for (let s = 0; s < t; s++) st.prefixMin[s] = min = Math.min(min, lowest(st.levels[s]!))
  st.suffixMax[t] = -Infinity
  for (let s = t - 1; s >= 0; s--) st.suffixMax[s] = Math.max(st.suffixMax[s + 1]!, highest(st.levels[s]!))
}

function makeState(pods: number[][], objective: Objective): State {
  const t = pods.length
  const costs = pods.map((pod, slot) => {
    const c = new Float64Array(objective.width)
    objective.podInto(pod, slot, c)
    return c
  })
  const levels = pods.map(pod => pod.map(i => objective.pts[i]!).sort((a, b) => b - a))
  const st: State = {
    pods, costs, levels,
    orderPen: new Float64Array(Math.max(0, t - 1)),
    gapPen: new Float64Array(Math.max(0, t - 1)),
    prefixMin: new Float64Array(t),
    suffixMax: new Float64Array(t + 1),
    total: new Float64Array(objective.width),
  }
  refreshBounds(st)
  for (let s = 0; s + 1 < t; s++) {
    st.orderPen[s] = objective.order(levels[s]!, levels[s + 1]!)
    st.gapPen[s] = objective.gap(st.prefixMin[s]!, st.suffixMax[s + 1]!)
  }
  for (const c of costs) for (let k = 1; k < c.length; k++) st.total[k]! += c[k]!
  for (let s = 0; s + 1 < t; s++) st.total[0]! += st.orderPen[s]! + st.gapPen[s]!
  return st
}

function cloneState(st: State): State {
  return {
    pods: st.pods.map(p => [...p]),
    costs: st.costs.map(c => c.slice()),
    levels: st.levels.map(l => [...l]),
    orderPen: st.orderPen.slice(),
    gapPen: st.gapPen.slice(),
    prefixMin: st.prefixMin.slice(),
    suffixMax: st.suffixMax.slice(),
    total: st.total.slice(),
  }
}

/**
 * Orçamento de trocas avaliadas nas tentativas extras da busca (perturbar e
 * otimizar de novo). Em eventos grandes, as últimas melhorias são mínimas e só
 * nos grupos de menos pontos; o orçamento mantém o pareamento em ~2 s e, por
 * contar trocas (não tempo), o resultado é o mesmo em qualquer computador.
 */
const EXTRA_SEARCH_BUDGET = 1_500_000

/** Áreas de trabalho reaproveitadas entre avaliações (evita alocar a cada troca). */
interface Scratch {
  /** Trocas avaliadas até agora. */
  evaluations: number
  a: Cost
  b: Cost
  total: Cost
  gap: Float64Array
  order: Float64Array
}

function makeScratch(objective: Objective, tables: number): Scratch {
  return {
    evaluations: 0,
    a: new Float64Array(objective.width),
    b: new Float64Array(objective.width),
    total: new Float64Array(objective.width),
    gap: new Float64Array(Math.max(1, tables)),
    order: new Float64Array(4),
  }
}

/**
 * Tenta trocar o jogador `x` da mesa `i` com o `y` da mesa `j`; mantém a troca
 * se o custo total diminuir (ou sempre, com `force`). Retorna se trocou.
 */
function trySwap(st: State, objective: Objective, scratch: Scratch, i: number, j: number, x: number, y: number, force = false): boolean {
  scratch.evaluations++
  const podA = st.pods[i]!
  const podB = st.pods[j]!
  const a = podA[x]!
  const b = podB[y]!
  podA[x] = b
  podB[y] = a
  objective.podInto(podA, i, scratch.a)
  objective.podInto(podB, j, scratch.b)
  const total = scratch.total
  total.set(st.total)
  for (let k = 1; k < total.length; k++) total[k] = total[k]! - st.costs[i]![k]! - st.costs[j]![k]! + scratch.a[k]! + scratch.b[k]!

  // Trocar dois jogadores com a mesma pontuação não muda o nível das mesas (nem as regras).
  let levelA: number[] | undefined
  let levelB: number[] | undefined
  const orderSlots: number[] = []
  const lo = Math.min(i, j)
  const hi = Math.max(i, j)
  if (objective.pts[a] !== objective.pts[b]) {
    levelA = podA.map(k => objective.pts[k]!).sort((p, q) => q - p)
    levelB = podB.map(k => objective.pts[k]!).sort((p, q) => q - p)
    const levelAt = (s: number) => (s === i ? levelA! : s === j ? levelB! : st.levels[s]!)
    let delta = 0
    for (const s of [i - 1, i, j - 1, j]) {
      if (s < 0 || s + 1 >= st.pods.length || orderSlots.includes(s)) continue
      scratch.order[orderSlots.length] = objective.order(levelAt(s), levelAt(s + 1))
      delta += scratch.order[orderSlots.length]! - st.orderPen[s]!
      orderSlots.push(s)
    }
    // Pair-down: só mudam as divisas entre as duas mesas trocadas (fora delas, as duas
    // mesas ficam juntas do mesmo lado, e os jogadores do lado não mudam).
    let minAbove = lo > 0 ? st.prefixMin[lo - 1]! : Infinity
    for (let s = lo; s < hi; s++) {
      minAbove = Math.min(minAbove, lowest(levelAt(s)))
      let maxBelow = st.suffixMax[hi + 1]!
      for (let u = hi; u > s; u--) maxBelow = Math.max(maxBelow, highest(levelAt(u)))
      scratch.gap[s - lo] = objective.gap(minAbove, maxBelow)
      delta += scratch.gap[s - lo]! - st.gapPen[s]!
    }
    total[0] = st.total[0]! + delta
  }

  if (force || compareCost(total, st.total) < 0) {
    st.costs[i]!.set(scratch.a)
    st.costs[j]!.set(scratch.b)
    st.total.set(total)
    if (levelA && levelB) {
      st.levels[i] = levelA
      st.levels[j] = levelB
      orderSlots.forEach((s, k) => { st.orderPen[s] = scratch.order[k]! })
      for (let s = lo; s < hi; s++) st.gapPen[s] = scratch.gap[s - lo]!
      refreshBounds(st)
    }
    return true
  }
  podA[x] = a
  podB[y] = b
  return false
}

/** Troca pares de jogadores entre mesas enquanto o custo total diminuir. */
function localSearch(st: State, objective: Objective, scratch: Scratch, rng: Rng) {
  for (let pass = 0; pass < 50; pass++) {
    let improved = false
    // Percorre as mesas em ordem aleatória para não viciar o resultado.
    for (const i of shuffle(st.pods.map((_, k) => k), rng)) {
      for (let j = 0; j < st.pods.length; j++) {
        if (i === j) continue
        for (let x = 0; x < st.pods[i]!.length; x++) {
          for (let y = 0; y < st.pods[j]!.length; y++) {
            if (trySwap(st, objective, scratch, i, j, x, y)) improved = true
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
 * prioridades (ver `Cost`):
 * 1. regras das mesas: a mesa de cima nunca tem jogadores piores que a de
 *    baixo (comparando do melhor para o pior de cada mesa), e ninguém fica numa
 *    mesa abaixo de alguém com mais de `maxPairDownGap` pontos a menos — ou
 *    seja, quem desce (pair-down) troca de lugar com alguém dentro do limite;
 * 2. evitar reencontros — só aqui alguém desce de mesa, e só dentro do limite;
 * 3. mexer o mínimo, primeiro nos grupos de menos pontos e, dentro do grupo,
 *    nos piores por desempate (os melhores ficam mais acima).
 *
 * Como algumas correções exigem mover 3 ou mais jogadores de uma vez, a busca
 * é iterada: a melhor solução é perturbada com trocas aleatórias e otimizada
 * de novo, até várias tentativas seguidas sem melhora (só aceita melhora estrita).
 */
export function pairSwiss({
  rankedIds, points, history, rng = Math.random, sizes = podSizes(rankedIds.length), avoidRematches = true, maxPairDownGap = Infinity,
}: SwissPairingInput): string[][] {
  const n = rankedIds.length
  // Índices numéricos (= posição na classificação) + matriz de reencontros: o custo é avaliado milhões de vezes.
  const pts = Float64Array.from(rankedIds, id => points.get(id) ?? 0)
  const repeats = new Uint16Array(n * n)
  if (avoidRematches) {
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) repeats[a * n + b] = a === b ? 0 : timesPaired(history, rankedIds[a]!, rankedIds[b]!)
    }
  }
  // Faixa "natural" de cada mesa na classificação.
  const starts: number[] = []
  for (let s = 0, acc = 0; s < sizes.length; acc += sizes[s]!, s++) starts.push(acc)
  // Grupos de pontuação, do maior para o menor.
  const groupValues = [...new Set(pts)].sort((a, b) => b - a)
  const groupOf = Int32Array.from(pts, p => groupValues.indexOf(p))
  const width = 2 + groupValues.length

  const objective: Objective = {
    pts,
    width,
    podInto: (pod, slot, cost) => {
      cost.fill(0)
      const first = starts[slot]!
      const last = first + sizes[slot]! - 1
      for (let i = 0; i < pod.length; i++) {
        const a = pod[i]!
        const off = a < first ? first - a : a > last ? a - last : 0
        cost[2 + groupOf[a]!]! += off * off
        for (let j = i + 1; j < pod.length; j++) cost[1]! += repeats[a * n + pod[j]!]!
      }
    },
    // Mesa de cima com jogadores piores que a de baixo.
    order: (upper, lower) => Math.max(0, compareLevels(upper, lower)),
    // Alguém abaixo com mais de `maxPairDownGap` pontos sobre alguém acima.
    gap: (minAbove, maxBelow) => (Number.isFinite(maxPairDownGap) ? Math.max(0, maxBelow - minAbove - maxPairDownGap) : 0),
  }

  // Ponto de partida: mesas preenchidas pela classificação (cumpre as regras, sem deslocamentos).
  const scratch = makeScratch(objective, sizes.length)
  let st = makeState(sizes.map((size, s) => Array.from({ length: size }, (_, k) => starts[s]! + k)), objective)
  localSearch(st, objective, scratch, rng)

  const isZero = (c: Cost) => c.every(v => v === 0)
  if (st.pods.length > 1 && !isZero(st.total)) {
    let best = cloneState(st)
    const maxStale = 60
    const budget = scratch.evaluations + EXTRA_SEARCH_BUDGET
    for (let it = 0, stale = 0; it < 400 && stale < maxStale && !isZero(best.total) && scratch.evaluations < budget; it++) {
      st = cloneState(best)
      const kicks = 2 + Math.floor(rng() * 2)
      for (let k = 0; k < kicks; k++) {
        const i = Math.floor(rng() * st.pods.length)
        const j = (i + 1 + Math.floor(rng() * (st.pods.length - 1))) % st.pods.length
        trySwap(st, objective, scratch, i, j, Math.floor(rng() * st.pods[i]!.length), Math.floor(rng() * st.pods[j]!.length), true)
      }
      localSearch(st, objective, scratch, rng)
      if (compareCost(st.total, best.total) < 0) {
        best = st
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
