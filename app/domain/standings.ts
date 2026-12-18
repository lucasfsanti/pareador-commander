import { CONSOLATION_LABEL, FINAL_LABEL, isPlayoffs } from './playoffs'
import { normalizedSeat, type OpponentHistory } from './pods'
import { podAdvancer } from './topcut'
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

/**
 * Grupo do jogador no resultado final: 0 = campeão, 1 = jogou a final, 2 = jogou o top cut, 3 = ficou no suíço.
 * No Playoffs: 2 = venceu a mesa de consolação, 3 = jogou a consolação.
 */
export type FinishGroup = 0 | 1 | 2 | 3

/** Mesas de final: a mesa chamada "Final" ou, sem nome, as da rodada "Final" do top cut. */
function finalPods(t: Tournament): Pod[] {
  return t.rounds.filter(r => r.stage === 'top').flatMap(r => r.pods.filter(p => p.label ? p.label === FINAL_LABEL : r.label === FINAL_LABEL))
}

/** Grupo de cada jogador no resultado do top cut (vazio se o torneio não teve top cut). */
export function finishGroups(t: Tournament): Map<string, FinishGroup> {
  const groups = new Map<string, FinishGroup>()
  const top = t.rounds.filter(r => r.stage === 'top')
  if (!top.length) return groups
  for (const r of top) for (const id of [...r.pods.flatMap(p => p.playerIds), ...(r.advancedIds ?? [])]) groups.set(id, 2)
  if (isPlayoffs(t)) {
    // Consolação: o vencedor fica logo depois dos finalistas (5º), os outros depois dele.
    // Empate: fica com o 5º lugar quem está melhor na classificação, como em quem avança.
    for (const pod of top.flatMap(r => r.pods).filter(p => p.label === CONSOLATION_LABEL)) {
      const winner = pod.result ? podAdvancer(pod.result, computeStandings(t).map(s => s.player.id), pod.playerIds) : undefined
      for (const id of pod.playerIds) groups.set(id, id === winner ? 2 : 3)
    }
  }
  for (const p of finalPods(t)) for (const id of p.playerIds) groups.set(id, 1)
  if (t.championId && groups.has(t.championId)) groups.set(t.championId, 0)
  return groups
}

/**
 * Pontos de uma mesa do top cut (semifinal ou final), somados aos do suíço na
 * classificação final. Na pontuação por colocação a vitória vale os pontos de
 * 1º lugar e o resto não pontua: o top cut só registra quem venceu a mesa.
 */
export function topCutPoints(result: PodResult, playerId: string, scoring: ScoringConfig): number {
  const outcome = outcomeFor(result, playerId)
  if (scoring.type === 'placement') return outcome === 'win' ? scoring.placement[0] ?? 0 : 0
  return outcome === 'win' ? scoring.win : outcome === 'draw' ? scoring.draw : outcome === 'loss' ? scoring.loss : 0
}

/**
 * Classificação mostrada nas telas, no CSV, na imagem e no histórico online.
 *
 * Torneio encerrado: pontos, vitórias, empates e derrotas somam também o top
 * cut. A ordem é: campeão em 1º; depois quem jogou a final, depois quem jogou o
 * top cut e por fim os demais. Dentro de cada grupo valem os critérios do suíço,
 * com os totais: pontos → OW% (só do suíço) → vitórias (1º lugares) → sorteio.
 *
 * Antes do fim é a própria classificação do suíço. `swissRank` guarda a posição
 * no suíço.
 */
export function finalStandings(t: Tournament, swiss: Standing[] = computeStandings(t)): Standing[] {
  const rows = swiss.map(s => ({ ...s, swissRank: s.rank }))
  if (t.status !== 'finished') return rows

  const { scoring } = t.settings
  const byId = new Map(rows.map(r => [r.player.id, r]))
  for (const pod of t.rounds.filter(r => r.stage === 'top').flatMap(r => r.pods)) {
    if (!pod.result || pod.result.kind === 'bye') continue
    for (const id of pod.playerIds) {
      const row = byId.get(id)
      if (!row) continue
      const outcome = outcomeFor(pod.result, id)
      row.points += topCutPoints(pod.result, id, scoring)
      row.matches++
      if (outcome === 'win') row.wins++
      // Na pontuação por colocação o retrospecto é "1º-outros": empate conta como "outros".
      else if (outcome === 'draw' && scoring.type !== 'placement') row.draws++
      else row.losses++
    }
  }

  const groups = finishGroups(t)
  const group = (s: Standing) => groups.get(s.player.id) ?? 3
  return rows
    .sort((a, b) =>
      (group(a) - group(b))
      || (b.points - a.points)
      || (b.opponentWinRate - a.opponentWinRate)
      || (b.wins - a.wins)
      || (a.player.seed - b.player.seed),
    )
    .map((s, i) => ({ ...s, rank: i + 1 }))
}

/** Quantos jogaram o top cut de um torneio encerrado (a linha do corte na classificação final), se houve top cut. */
export function finalCutLine(t: Tournament): number | undefined {
  if (t.status !== 'finished') return undefined
  const groups = finishGroups(t)
  // No Playoffs todos jogam as finais: a linha separa a mesa final da consolação.
  const n = isPlayoffs(t) ? [...groups.values()].filter(g => g <= 1).length : groups.size
  return n && n < t.players.length ? n : undefined
}

/** Playoffs encerrado: quem venceu a mesa de consolação (5º lugar). */
export function consolationWinnerId(t: Tournament): string | undefined {
  if (!isPlayoffs(t) || t.status !== 'finished') return undefined
  return [...finishGroups(t)].find(([, g]) => g === 2)?.[0]
}

/** Ids de quem jogou a final e não foi campeão. */
export function finalistIds(t: Tournament): string[] {
  return [...finishGroups(t)].filter(([, g]) => g === 1).map(([id]) => id)
}

/**
 * Retrospecto de cada jogador ao começar cada rodada (chave: número da rodada):
 * pontos e V-E-D do suíço das rodadas anteriores. É o que as mesas mostram ao lado
 * do nome; o resultado da própria rodada aparece na mesa. No top cut vale o suíço inteiro.
 */
export function recordsBeforeRounds(t: Tournament): Map<number, Map<string, Standing>> {
  const records = new Map<number, Map<string, Standing>>()
  t.rounds.forEach((round, index) => {
    const before = computeStandings({ ...t, rounds: t.rounds.slice(0, index) })
    records.set(round.number, new Map(before.map(s => [s.player.id, s])))
  })
  return records
}
