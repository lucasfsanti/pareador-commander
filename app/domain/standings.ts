import { normalizedSeat, type OpponentHistory } from './pods'
import type { Pod, PodResult, Standing, Tournament } from './types'

export type PlayerOutcome = 'win' | 'draw' | 'loss'

export function outcomeFor(result: PodResult, playerId: string): PlayerOutcome {
  if (result.kind === 'win') return result.winnerId === playerId ? 'win' : 'loss'
  return result.drawIds.includes(playerId) ? 'draw' : 'loss'
}

function swissPods(t: Tournament): Pod[] {
  return t.rounds.filter(r => r.stage === 'swiss').flatMap(r => r.pods)
}

/** Histórico de quem já sentou com quem (só rodadas suíças). */
export function opponentHistory(t: Tournament): OpponentHistory {
  const history: OpponentHistory = new Map()
  for (const pod of swissPods(t)) {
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
    pod.playerIds.forEach((id, index) => {
      const list = seats.get(id) ?? []
      list.push(normalizedSeat(index, pod.playerIds.length))
      seats.set(id, list)
    })
  }
  return seats
}

/**
 * Classificação do suíço.
 * Critérios: pontos → OW% (aproveitamento médio dos oponentes, com piso)
 * → número de vitórias → seed sorteado na inscrição.
 */
export function computeStandings(t: Tournament): Standing[] {
  const { points: cfg, opponentWinFloor } = t.settings
  const base = new Map<string, Omit<Standing, 'rank' | 'opponentWinRate'> & { opponents: string[] }>()

  for (const player of t.players) {
    base.set(player.id, {
      player,
      points: 0,
      wins: 0,
      draws: 0,
      losses: 0,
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
      if (outcome === 'win') { row.wins++; row.points += cfg.win }
      else if (outcome === 'draw') { row.draws++; row.points += cfg.draw }
      else { row.losses++; row.points += cfg.loss }
      row.opponents.push(...pod.playerIds.filter(o => o !== id))
    }
  }

  for (const row of base.values()) {
    const max = row.matches * cfg.win
    row.winRate = max > 0 ? row.points / max : 0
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
