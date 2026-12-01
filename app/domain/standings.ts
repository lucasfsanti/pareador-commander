import { normalizedSeat, type OpponentHistory } from './pods'
import { maxMatchPoints } from './settings'
import type { Pod, PodResult, ScoringConfig, Standing, Tournament } from './types'

export type PlayerOutcome = 'win' | 'draw' | 'loss' | 'bye'

export function outcomeFor(result: PodResult, playerId: string): PlayerOutcome {
  switch (result.kind) {
    case 'win': return result.winnerId === playerId ? 'win' : 'loss'
    case 'draw': return result.drawIds.includes(playerId) ? 'draw' : 'loss'
    case 'ranking': return result.order[0] === playerId ? 'win' : 'loss'
    case 'bye': return 'bye'
  }
}

/** Colocação (1 = primeiro) numa mesa pontuada por colocação. */
export function placementOf(result: PodResult, playerId: string): number | undefined {
  if (result.kind !== 'ranking') return undefined
  const index = result.order.indexOf(playerId)
  return index >= 0 ? index + 1 : undefined
}

/** Pontos que um jogador fez numa mesa, conforme a pontuação do torneio. */
export function pointsFor(result: PodResult, playerId: string, scoring: ScoringConfig): number {
  if (result.kind === 'bye') return scoring.bye
  if (result.kind === 'ranking') {
    const place = placementOf(result, playerId)
    return place ? scoring.placement[place - 1] ?? 0 : 0
  }
  const outcome = outcomeFor(result, playerId)
  return outcome === 'win' ? scoring.win : outcome === 'draw' ? scoring.draw : scoring.loss
}

function swissPods(t: Tournament): Pod[] {
  return t.rounds.filter(r => r.stage === 'swiss').flatMap(r => r.pods)
}

/** Histórico de quem já sentou com quem (só rodadas suíças). */
export function opponentHistory(t: Tournament): OpponentHistory {
  const history: OpponentHistory = new Map()
  for (const pod of swissPods(t)) {
    if (pod.bye) continue
    for (const a of pod.playerIds) {
      const map = history.get(a) ?? new Map<string, number>()
      for (const b of pod.playerIds) {
        if (a !== b) map.set(b, (map.get(b) ?? 0) + 1)
      }
      history.set(a, map)
    }
  }
  return history
}

/** Posições de assento normalizadas já ocupadas por cada jogador. */
export function seatHistory(t: Tournament): Map<string, number[]> {
  const seats = new Map<string, number[]>()
  for (const pod of swissPods(t)) {
    if (pod.bye) continue
    pod.playerIds.forEach((id, index) => {
      const list = seats.get(id) ?? []
      list.push(normalizedSeat(index, pod.playerIds.length))
      seats.set(id, list)
    })
  }
  return seats
}

/** Quantos byes cada jogador já recebeu. */
export function byeHistory(t: Tournament): Map<string, number> {
  const byes = new Map<string, number>()
  for (const pod of swissPods(t)) {
    if (pod.bye) for (const id of pod.playerIds) byes.set(id, (byes.get(id) ?? 0) + 1)
  }
  return byes
}

/**
 * Classificação do suíço.
 * Critérios: pontos → OW% (aproveitamento médio dos oponentes, com piso)
 * → número de vitórias (1º lugares) → seed sorteado na inscrição.
 * Byes contam pontos, mas não entram no OW% de ninguém.
 */
export function computeStandings(t: Tournament): Standing[] {
  const { scoring, opponentWinFloor } = t.settings
  const max = maxMatchPoints(scoring)
  const base = new Map<string, Omit<Standing, 'rank' | 'opponentWinRate'> & { opponents: string[] }>()

  for (const player of t.players) {
    base.set(player.id, {
      player,
      points: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      byes: 0,
      matches: 0,
      winRate: 0,
      dropped: player.droppedAfterRound !== undefined,
      opponents: [],
    })
  }

  for (const pod of swissPods(t)) {
    if (!pod.result) continue
    for (const id of pod.playerIds) {
      const row = base.get(id)
      if (!row) continue
      const outcome = outcomeFor(pod.result, id)
      row.matches++
      row.points += pointsFor(pod.result, id, scoring)
      if (outcome === 'win') row.wins++
      else if (outcome === 'draw') row.draws++
      else if (outcome === 'bye') row.byes++
      else row.losses++
      row.opponents.push(...pod.playerIds.filter(o => o !== id))
    }
  }

  for (const row of base.values()) {
    row.winRate = row.matches > 0 && max > 0 ? Math.min(1, row.points / (row.matches * max)) : 0
  }

  const rows: Standing[] = [...base.values()].map((row) => {
    const opp = row.opponents.map(id => Math.max(opponentWinFloor, base.get(id)?.winRate ?? 0))
    const opponentWinRate = opp.length ? opp.reduce((s, v) => s + v, 0) / opp.length : 0
    const { opponents: _opponents, ...rest } = row
    return { ...rest, opponentWinRate, rank: 0 }
  })

  rows.sort((a, b) =>
    (b.points - a.points)
    || (b.opponentWinRate - a.opponentWinRate)
    || (b.wins - a.wins)
    || (a.player.seed - b.player.seed),
  )
  rows.forEach((row, i) => { row.rank = i + 1 })
  return rows
}
