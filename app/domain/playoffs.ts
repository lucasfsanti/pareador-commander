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
/** Vagas ainda livres no Playoffs (inscritos que não saíram contam). */
export function playoffsOpenSpots(t: Tournament): number {
  return Math.max(0, PLAYOFFS_PLAYERS - t.players.filter(p => p.droppedAfterRound === undefined).length)
}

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

/**
 * No Playoffs as listas ficam secretas para todos até o fim do torneio,
 * inclusive para o organizador: cada jogador manda a própria lista pela página
 * do evento, e a página de organizador não mostra as listas nem os links.
 * (O dado continua no navegador do organizador, que precisa dele para publicar
 * as listas no fim; o que muda é que nenhuma tela o mostra.)
 */
export function listsHiddenFromOrganizer(t: Pick<Tournament, 'settings' | 'status'>): boolean {
  return isPlayoffs(t) && t.status !== 'finished'
}

export interface RosterEntry {
  name: string
  email: string
  /** Jogador escolhido no cadastro do site (`players.id`): a inscrição já nasce ligada à conta. */
  playerId?: string
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * O que impede criar o Playoffs com estes jogadores (ou `undefined` se pode):
 * jogador, nome (sem cadastro) ou e-mail repetidos, ou e-mail inválido. Pode criar
 * com menos de 8: o resto entra pela tela de inscrições até sortear a rodada 1.
 * Quem vem do cadastro do site já fica ligado à conta (para mandar a lista).
 */
export function playoffsRosterProblem(roster: RosterEntry[]): string | undefined {
  const filled = roster.filter(r => r.name.trim())
  if (filled.length > PLAYOFFS_PLAYERS) return `O Playoffs tem só ${PLAYOFFS_PLAYERS} jogadores.`
  const bad = filled.find(r => r.email.trim() && !EMAIL.test(r.email.trim()))
  if (bad) return `E-mail inválido: ${bad.email.trim()}.`
  const seen = new Set<string>()
  for (const r of filled) {
    if (r.playerId) {
      if (seen.has(`p:${r.playerId}`)) return `Jogador repetido: ${r.name.trim()}.`
      seen.add(`p:${r.playerId}`)
    }
    // Dois cadastros diferentes podem ter o mesmo nome; sem cadastro, o nome é o que diferencia.
    const name = `n:${r.name.trim().toLowerCase()}`
    if (!r.playerId && seen.has(name)) return `Nome repetido: ${r.name.trim()}.`
    seen.add(name)
    const email = r.email.trim().toLowerCase()
    if (email) {
      if (seen.has(`e:${email}`)) return `E-mail repetido: ${r.email.trim()}.`
      seen.add(`e:${email}`)
    }
  }
  return undefined
}
