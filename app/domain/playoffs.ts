/**
 * Playoffs: formato fechado para exatamente 8 jogadores, em três rodadas.
 *
 * - Rodada 1: duas mesas de 4, sorteadas (o organizador pode trocar jogadores
 *   de mesa antes de lançar resultados). O vencedor de cada mesa vai à final.
 * - Rodada 2: os 6 que não venceram jogam duas mesas de 3, sorteadas com o
 *   mínimo de reencontros da rodada 1. O vencedor de cada mesa também vai à final.
 * - Finais: a mesa "Final" com os 4 classificados disputa o título; a mesa
 *   "Consolação" reúne os outros 4, valendo um prêmio extra.
 *
 * As rodadas 1 e 2 ficam com `stage: 'swiss'` (contam pontos, OW% e assentos
 * como o suíço) e as finais com `stage: 'top'` (como a final de um top cut).
 * Assim o banco, a pontuação e o timer funcionam sem nada novo. Em empate, avança
 * quem está melhor na classificação (pontos → OW% → vitórias → sorteio).
 */
import { shuffle } from '@countergamehouse/libs/evento/random'
import { assignSeats, timesPaired } from './pods'
import { computeStandings, opponentHistory, seatHistory } from './standings'
import { podAdvancer } from './topcut'
import type { Pod, Rng, Round, Tournament } from './types'

export const PLAYOFFS_PLAYERS = 8
export const PLAYOFFS_ROUNDS = 3
export const FINAL_LABEL = 'Final'
export const CONSOLATION_LABEL = 'Consolação'
export const FINALS_ROUND_LABEL = 'Finais'

export function isPlayoffs(t: Pick<Tournament, 'settings'>): boolean {
  return t.settings.pairing.method === 'playoffs'
}

/** Ordem usada para decidir quem avança num empate: a classificação atual. */
export function advancementOrder(t: Tournament): string[] {
  return computeStandings(t).map(s => s.player.id)
}

const isActive = (t: Tournament, id: string) => t.players.some(p => p.id === id && p.droppedAfterRound === undefined)

/** Quem já garantiu vaga na final ao fim desta rodada (1 ou 2): os que avançaram antes + o vencedor de cada mesa. */
export function playoffsQualifiers(t: Tournament, round: Round, order: string[] = advancementOrder(t)): string[] {
  const winners = round.pods.map((pod) => {
    if (!pod.result) throw new Error(`Mesa ${pod.table} ainda sem resultado.`)
    return podAdvancer(pod.result, order, pod.playerIds)
  })
  return [...(round.advancedIds ?? []), ...winners]
}

/** Divide os jogadores em duas mesas (a maior primeiro), com o mínimo de reencontros; entre as melhores, vale o sorteio. */
function splitWithFewestRematches(ids: string[], history: ReturnType<typeof opponentHistory>, rng: Rng): string[][] {
  if (ids.length <= 3) return [ids]
  const shuffled = shuffle(ids, rng)
  const size = Math.ceil(shuffled.length / 2)
  const rematches = (group: string[]) => {
    let n = 0
    for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) n += timesPaired(history, group[i]!, group[j]!)
    return n
  }
  let best: string[][] = [shuffled.slice(0, size), shuffled.slice(size)]
  let bestCost = Infinity
  // Até 8 jogadores: no máximo C(8,4) = 70 divisões.
  const pick = (start: number, chosen: number[]) => {
    if (chosen.length === size) {
      const a = chosen.map(i => shuffled[i]!)
      const b = shuffled.filter((_, i) => !chosen.includes(i))
      const cost = rematches(a) + rematches(b)
      if (cost < bestCost) {
        bestCost = cost
        best = [a, b]
      }
      return
    }
    for (let i = start; i < shuffled.length; i++) pick(i + 1, [...chosen, i])
  }
  pick(0, [])
  return best
}

function seat(t: Tournament, ids: string[], rng: Rng): string[] {
  return t.settings.pairing.seating === 'balanced' ? assignSeats(ids, seatHistory(t), rng) : shuffle(ids, rng)
}

/** Monta a rodada `number` (1, 2 ou 3) do Playoffs. A rodada anterior precisa estar completa. */
export function buildPlayoffsRound(t: Tournament, number: number, rng: Rng = Math.random): Round {
  const active = t.players.filter(p => p.droppedAfterRound === undefined).map(p => p.id)

  if (number === 1) {
    if (active.length !== PLAYOFFS_PLAYERS) throw new Error(playoffsSizeProblem(active.length)!)
    const order = shuffle(active, rng)
    const pods: Pod[] = [order.slice(0, 4), order.slice(4)].map((ids, i) => ({ table: i + 1, playerIds: seat(t, ids, rng) }))
    return { number, stage: 'swiss', label: 'Rodada 1', pods }
  }

  const previous = t.rounds[number - 2]
  if (!previous) throw new Error(`Falta a rodada ${number - 1}.`)
  const qualified = playoffsQualifiers(t, previous).filter(id => isActive(t, id))
  const others = active.filter(id => !qualified.includes(id))

  if (number === 2) {
    if (others.length < 2) throw new Error('Jogadores insuficientes para a rodada 2.')
    const pods: Pod[] = splitWithFewestRematches(others, opponentHistory(t), rng)
      .map((ids, i) => ({ table: i + 1, playerIds: seat(t, ids, rng) }))
    return { number, stage: 'swiss', label: 'Rodada 2', pods, advancedIds: qualified }
  }

  if (number === 3) {
    const pods: Pod[] = [{ table: 1, label: FINAL_LABEL, playerIds: seat(t, qualified, rng) }]
    if (others.length >= 2) pods.push({ table: 2, label: CONSOLATION_LABEL, playerIds: seat(t, others, rng) })
    return { number, stage: 'top', label: FINALS_ROUND_LABEL, pods }
  }

  throw new Error(`O Playoffs tem só ${PLAYOFFS_ROUNDS} rodadas.`)
}

/** Por que o Playoffs não pode começar com este número de jogadores ativos (ou `undefined` se pode). */
export function playoffsSizeProblem(activeCount: number): string | undefined {
  if (activeCount === PLAYOFFS_PLAYERS) return undefined
  return `O Playoffs precisa de exatamente ${PLAYOFFS_PLAYERS} jogadores ativos (agora: ${activeCount}).`
}

/**
 * Troca dois jogadores de lugar nas mesas da rodada atual do Playoffs (para
 * montar as mesas à mão). Só nas rodadas 1 e 2, antes de lançar o resultado das
 * mesas envolvidas; nas finais as mesas são definidas pelos resultados.
 */
export function swapPlayers(t: Tournament, a: string, b: string) {
  if (!isPlayoffs(t)) throw new Error('Trocar jogadores de mesa só vale no Playoffs.')
  const round = t.rounds[t.rounds.length - 1]
  if (!round || t.status === 'finished' || round.stage !== 'swiss') throw new Error('Nas finais as mesas são definidas pelos resultados.')
  const podA = round.pods.find(p => p.playerIds.includes(a))
  const podB = round.pods.find(p => p.playerIds.includes(b))
  if (!podA || !podB) throw new Error('Os dois jogadores precisam estar nas mesas desta rodada.')
  if (podA.result || podB.result) throw new Error('Limpe o resultado da mesa antes de trocar jogadores.')
  const i = podA.playerIds.indexOf(a)
  const j = podB.playerIds.indexOf(b)
  podA.playerIds[i] = b
  podB.playerIds[j] = a
}

/** A troca de jogadores está liberada nesta rodada? (Playoffs, rodada 1 ou 2, alguma mesa sem resultado.) */
export function canSwapPlayers(t: Tournament, round: Round | undefined): boolean {
  return isPlayoffs(t) && t.status !== 'finished' && !!round && round === t.rounds[t.rounds.length - 1]
    && round.stage === 'swiss' && round.pods.filter(p => !p.result).length > 0
}

/** Um lugar numa mesa da chave: o jogador, quando já se sabe, ou de onde ele vem. */
export interface BracketSlot {
  playerId?: string
  /** De onde vem quem ocupa o lugar ("Vencedor · Rodada 1, Mesa 1") ou "A sortear". */
  from: string
  /** Para onde vai depois da mesa: final, rodada 2 ou consolação. Só com o resultado lançado. */
  next?: 'final' | 'round2' | 'consolation'
  winner?: boolean
}

export interface BracketTable {
  key: string
  title: string
  /** pending: ainda não pareada · playing: em jogo · done: com resultado. */
  status: 'pending' | 'playing' | 'done'
  slots: BracketSlot[]
}

export interface PlayoffsBracket {
  round1: BracketTable[]
  round2: BracketTable[]
  final: BracketTable
  consolation: BracketTable
}

/**
 * Chave do Playoffs: as três fases com quem está (ou vai estar) em cada mesa.
 * Preenche aos poucos: o vencedor de uma mesa já aparece na final assim que o
 * resultado é lançado, antes de a próxima rodada ser pareada.
 */
export function playoffsBracket(t: Tournament): PlayoffsBracket {
  const order = advancementOrder(t)
  const winnerOf = (pod?: Pod) => (pod?.result ? podAdvancer(pod.result, order, pod.playerIds) : undefined)
  const [r1, r2, r3] = t.rounds
  const tableName = (round: number, table: number) => `Rodada ${round}, Mesa ${table}`

  const played = (round: Round | undefined, number: number, size: number, sizes: number, next: (won: boolean) => BracketSlot['next']): BracketTable[] =>
    Array.from({ length: sizes }, (_, i) => {
      const pod = round?.pods[i]
      const winner = winnerOf(pod)
      return {
        key: `r${number}-${i + 1}`,
        title: `Mesa ${i + 1}`,
        status: !pod ? 'pending' : pod.result ? 'done' : 'playing',
        slots: pod
          ? pod.playerIds.map(id => ({ playerId: id, from: '', winner: id === winner, next: winner ? next(id === winner) : undefined }))
          : Array.from({ length: size }, () => ({ from: 'A sortear' })),
      }
    })

  const round1 = played(r1, 1, 4, 2, won => (won ? 'final' : 'round2'))
  const round2 = played(r2, 2, 3, 2, won => (won ? 'final' : 'consolation'))

  // Final: os vencedores na ordem das mesas de origem (rodada 1 e depois rodada 2).
  const sources: { round: number; table: number; pod?: Pod }[] = [
    { round: 1, table: 1, pod: r1?.pods[0] }, { round: 1, table: 2, pod: r1?.pods[1] },
    { round: 2, table: 1, pod: r2?.pods[0] }, { round: 2, table: 2, pod: r2?.pods[1] },
  ]
  const finalPod = r3?.pods.find(p => p.label === FINAL_LABEL)
  const consolationPod = r3?.pods.find(p => p.label === CONSOLATION_LABEL)
  const champion = t.championId ?? winnerOf(finalPod)
  const finalSlots: BracketSlot[] = sources.map(({ round, table, pod }) => {
    const id = winnerOf(pod)
    return { playerId: id, from: `Vencedor · ${tableName(round, table)}`, winner: !!id && id === champion && !!finalPod?.result }
  })
  // Quem saiu do torneio (drop) antes de a final ser pareada não ocupa a vaga.
  if (finalPod) {
    for (const slot of finalSlots) if (slot.playerId && !finalPod.playerIds.includes(slot.playerId)) slot.playerId = undefined
  }

  const consolationWinner = winnerOf(consolationPod)
  const losers = (r2?.pods ?? []).flatMap((pod, i) => {
    const w = winnerOf(pod)
    return w ? pod.playerIds.filter(id => id !== w).map(id => ({ id, from: tableName(2, i + 1) })) : []
  })
  const consolationSlots: BracketSlot[] = Array.from({ length: 4 }, (_, i) => {
    const known = losers[i]
    const fromTable = i < 2 ? 1 : 2
    return known
      ? { playerId: known.id, from: `Não classificado · ${known.from}`, winner: known.id === consolationWinner }
      : { from: `Não classificado · ${tableName(2, fromTable)}` }
  })

  return {
    round1,
    round2,
    final: {
      key: 'final',
      title: FINAL_LABEL,
      status: !finalPod ? 'pending' : finalPod.result ? 'done' : 'playing',
      slots: finalSlots,
    },
    consolation: {
      key: 'consolation',
      title: CONSOLATION_LABEL,
      status: !consolationPod ? 'pending' : consolationPod.result ? 'done' : 'playing',
      slots: consolationSlots,
    },
  }
}
