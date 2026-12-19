import { advancementOrder, buildPlayoffsRound, isPlayoffs, playoffsOpenSpots, playoffsSizeProblem, PLAYOFFS_PLAYERS, PLAYOFFS_ROUNDS } from './playoffs'
import { assignSeats, pairSwiss, pickByes, podPlan } from './pods'
import { newId, shuffle } from '@countergamehouse/libs/evento/random'
import { isUntimed, normalizeSettings, pairDownLimit } from './settings'
import { byeHistory, computeStandings, opponentHistory, seatHistory } from './standings'
import { buildFirstTopRound, buildNextTopRound, effectiveTopCut, podAdvancer } from './topcut'
import type { Player, PlayerSource, Pod, PodResult, Rng, Round, TimeStage, TopCutSize, Tournament, TournamentSettings } from './types'

export function createTournament(settings: Partial<TournamentSettings> = {}): Tournament {
  return {
    id: newId(),
    createdAt: new Date().toISOString(),
    settings: normalizeSettings(settings),
    players: [],
    rounds: [],
    status: 'registration',
  }
}

export interface NewPlayer {
  name: string
  email?: string
  commander?: string
  decklist?: string
  deckUrl?: string
  externalId?: string
  source?: PlayerSource
  playerId?: string
  registrationUpdatedAt?: string
}

function normalize(value?: string) {
  return value?.trim().toLowerCase() || undefined
}

export function findDuplicate(t: Tournament, p: NewPlayer): Player | undefined {
  const email = normalize(p.email)
  const name = normalize(p.name)
  return t.players.find(existing =>
    (p.playerId && existing.playerId === p.playerId)
    || (p.externalId && existing.externalId === p.externalId)
    || (email && normalize(existing.email) === email)
    || (!email && !existing.email && name && normalize(existing.name) === name),
  )
}

/** Inscreve um jogador; retorna `null` se já existir (mesmo id externo, e-mail ou nome sem e-mail). */
export function addPlayer(t: Tournament, p: NewPlayer, rng: Rng = Math.random): Player | null {
  if (t.status === 'finished' || t.status === 'top') throw new Error('Inscrições encerradas.')
  if (isPlayoffs(t) && t.rounds.length) throw new Error('Inscrições encerradas: o Playoffs já começou.')
  if (!p.name.trim()) throw new Error('Nome é obrigatório.')
  if (findDuplicate(t, p)) return null
  if (isPlayoffs(t) && !playoffsOpenSpots(t)) throw new Error(`O Playoffs já tem os ${PLAYOFFS_PLAYERS} jogadores.`)
  const player: Player = {
    id: newId(),
    name: p.name.trim(),
    email: p.email?.trim() || undefined,
    commander: p.commander?.trim() || undefined,
    decklist: p.decklist?.trim() || undefined,
    deckUrl: p.deckUrl?.trim() || undefined,
    externalId: p.externalId,
    source: p.source ?? 'manual',
    playerId: p.playerId,
    registrationUpdatedAt: p.registrationUpdatedAt,
    seed: rng(),
  }
  t.players.push(player)
  return player
}

export function removePlayer(t: Tournament, playerId: string) {
  const played = t.rounds.some(r => r.pods.some(p => p.playerIds.includes(playerId)))
  if (played) throw new Error('Jogador já participou de rodadas — use "drop" em vez de remover.')
  t.players = t.players.filter(p => p.id !== playerId)
}

export function swissRoundsPlayed(t: Tournament): number {
  return t.rounds.filter(r => r.stage === 'swiss').length
}

export function dropPlayer(t: Tournament, playerId: string) {
  const player = t.players.find(p => p.id === playerId)
  if (player) player.droppedAfterRound = swissRoundsPlayed(t)
}

export function undropPlayer(t: Tournament, playerId: string) {
  const player = t.players.find(p => p.id === playerId)
  if (player) delete player.droppedAfterRound
}

export function activePlayers(t: Tournament): Player[] {
  return t.players.filter(p => p.droppedAfterRound === undefined)
}

export function currentRound(t: Tournament): Round | undefined {
  return t.rounds[t.rounds.length - 1]
}

export function isRoundComplete(round: Round): boolean {
  return round.pods.every(p => p.result !== undefined)
}

export type NextStep =
  | { kind: 'swiss'; number: number }
  | { kind: 'playoffs'; number: number }
  | { kind: 'top-start' }
  | { kind: 'top-next' }
  | { kind: 'finish' }
  | { kind: 'blocked'; reason: string }

/** O que o botão "próxima rodada" vai fazer agora. */
export function nextStep(t: Tournament): NextStep {
  if (t.status === 'finished') return { kind: 'blocked', reason: 'Torneio encerrado.' }
  const round = currentRound(t)
  if (round && !isRoundComplete(round)) return { kind: 'blocked', reason: `Faltam resultados da rodada ${round.number}.` }

  if (isPlayoffs(t)) {
    const played = t.rounds.length
    if (played >= PLAYOFFS_ROUNDS) return { kind: 'finish' }
    const problem = played === 0 ? playoffsSizeProblem(activePlayers(t).length) : undefined
    return problem ? { kind: 'blocked', reason: problem } : { kind: 'playoffs', number: played + 1 }
  }

  if (t.status === 'top') return round && buildNextTopRound(round, t.topCutSeeds ?? []) ? { kind: 'top-next' } : { kind: 'finish' }

  const played = swissRoundsPlayed(t)
  if (played < t.settings.swissRounds) {
    if (activePlayers(t).length < 3) return { kind: 'blocked', reason: 'São necessários pelo menos 3 jogadores ativos.' }
    return { kind: 'swiss', number: played + 1 }
  }
  return effectiveTopCut(t.settings.topCut, activePlayers(t).length) > 0 ? { kind: 'top-start' } : { kind: 'finish' }
}

/** Avança o torneio: pareia a próxima rodada suíça, inicia/continua o top cut ou encerra. */
export function advance(t: Tournament, rng: Rng = Math.random): Round | null {
  const step = nextStep(t)
  switch (step.kind) {
    case 'blocked':
      throw new Error(step.reason)

    case 'swiss': {
      const { pairing } = t.settings
      const standings = computeStandings(t).filter(s => !s.dropped)
      const randomOrder = pairing.method === 'random' || step.number === 1
      let ranked = standings.map(s => s.player.id)
      if (randomOrder) ranked = shuffle(ranked, rng)

      const plan = podPlan(ranked.length, pairing.incompletePods)
      const byeIds = pickByes(ranked, plan.byes, byeHistory(t))
      const points = randomOrder ? new Map<string, number>() : new Map(standings.map(s => [s.player.id, s.points]))
      const groups = pairSwiss({
        rankedIds: ranked.filter(id => !byeIds.includes(id)),
        points,
        history: opponentHistory(t),
        rng,
        sizes: plan.sizes,
        avoidRematches: pairing.avoidRematches,
        maxPairDownGap: pairDownLimit(t.settings),
      })
      const seats = seatHistory(t)
      const pods: Pod[] = groups.map((ids, i) => ({
        table: i + 1,
        playerIds: pairing.seating === 'balanced' ? assignSeats(ids, seats, rng) : shuffle(ids, rng),
      }))
      byeIds.forEach((id, i) => pods.push({ table: groups.length + i + 1, playerIds: [id], bye: true, result: { kind: 'bye' } }))

      const round: Round = { number: step.number, stage: 'swiss', label: `Rodada ${step.number}`, pods }
      t.rounds.push(round)
      t.status = 'swiss'
      return round
    }

    case 'playoffs': {
      const round = buildPlayoffsRound(t, step.number, rng)
      t.rounds.push(round)
      t.status = round.stage === 'top' ? 'top' : 'swiss'
      return round
    }

    case 'top-start': {
      const standings = computeStandings(t).filter(s => !s.dropped)
      const size = effectiveTopCut(t.settings.topCut, standings.length)
      if (size === 0) throw new Error('Jogadores insuficientes para o top cut.')
      t.topCutSeeds = standings.map(s => s.player.id)
      const round = buildFirstTopRound(size, t.topCutSeeds, t.rounds.length + 1)
      t.rounds.push(round)
      t.status = 'top'
      return round
    }

    case 'top-next': {
      const round = buildNextTopRound(currentRound(t)!, t.topCutSeeds ?? [])!
      t.rounds.push(round)
      return round
    }

    case 'finish': {
      const last = currentRound(t)
      if (t.status === 'top' && last?.pods[0]?.result) {
        // A mesa 1 da última rodada é a final (no Playoffs, sem seeds: empate → classificação).
        const order = t.topCutSeeds ?? advancementOrder(t)
        t.championId = podAdvancer(last.pods[0].result, order, last.pods[0].playerIds)
      }
      else {
        t.championId = computeStandings(t).find(s => !s.dropped)?.player.id
      }
      t.status = 'finished'
      return null
    }
  }
}

/**
 * Lança (ou limpa) o resultado de uma mesa da rodada atual. Por padrão quem
 * lança é o organizador; `byPlayers` marca o resultado que veio dos
 * lançamentos dos jogadores (`applyPlayerReports`).
 */
export function reportResult(t: Tournament, roundNumber: number, table: number, result: PodResult | undefined, opts: { byPlayers?: boolean } = {}) {
  const round = t.rounds.find(r => r.number === roundNumber)
  if (!round) throw new Error(`Rodada ${roundNumber} não existe.`)
  if (round !== currentRound(t) || t.status === 'finished') throw new Error('Só é possível alterar resultados da rodada atual.')
  const pod = round.pods.find(p => p.table === table)
  if (!pod) throw new Error(`Mesa ${table} não existe.`)
  if (pod.bye) throw new Error('Mesas de bye não recebem resultado.')
  if (result) {
    const problem = resultProblem(t, round, pod, result)
    if (problem) throw new Error(problem)
  }
  pod.result = result
  if (result && opts.byPlayers) pod.resultBy = 'players'
  else delete pod.resultBy
}

/**
 * O que impede este resultado de valer nesta mesa, ou `undefined` se ele pode
 * ser lançado. Mesma regra de `report_result` no banco (migração
 * `resultados_dos_jogadores`): mudou num lugar, mude no outro.
 */
export function resultProblem(t: Tournament, round: Round, pod: Pod, result: PodResult): string | undefined {
  const expected = resultKindFor(t, round)
  if (expected === 'ranking' && result.kind !== 'ranking') return 'Este torneio pontua por colocação: informe a ordem da mesa.'
  if (expected !== 'ranking' && (result.kind === 'ranking' || result.kind === 'bye')) return 'Informe vencedor ou empate.'
  const ids = result.kind === 'win' ? [result.winnerId] : result.kind === 'draw' ? result.drawIds : result.kind === 'ranking' ? result.order : []
  if (ids.length === 0 || ids.some(id => !pod.playerIds.includes(id))) return 'Resultado com jogador fora da mesa.'
  if (result.kind === 'draw' && new Set(result.drawIds).size < 2) return 'Um empate precisa de pelo menos 2 jogadores.'
  if (result.kind === 'ranking' && (new Set(result.order).size !== pod.playerIds.length || result.order.length !== pod.playerIds.length)) {
    return 'A colocação precisa incluir todos os jogadores da mesa, uma vez cada.'
  }
  return undefined
}

/** Como os resultados desta rodada são lançados: colocação (suíço por colocação) ou vencedor/empate. */
export function resultKindFor(t: Tournament, round: Round): 'ranking' | 'wdl' {
  return round.stage === 'swiss' && t.settings.scoring.type === 'placement' ? 'ranking' : 'wdl'
}

/** Já há algum resultado lançado (fora byes automáticos)? */
export function hasReportedResults(round: Round): boolean {
  return round.pods.some(p => p.result && !p.bye)
}

/** Desfaz o pareamento da rodada atual (somente se nenhum resultado foi lançado). */
export function undoCurrentRound(t: Tournament) {
  const round = currentRound(t)
  if (!round) return
  if (hasReportedResults(round)) throw new Error('Apague os resultados antes de desfazer o pareamento.')
  t.rounds.pop()
  if (round.stage === 'top' && !t.rounds.some(r => r.stage === 'top')) {
    t.status = 'swiss'
    delete t.topCutSeeds
  }
  else if (t.rounds.length === 0) {
    t.status = 'registration'
  }
}

/** Reabre um torneio encerrado (ex.: resultado da final lançado errado). */
export function reopen(t: Tournament) {
  if (t.status !== 'finished') return
  delete t.championId
  t.status = t.rounds.some(r => r.stage === 'top') ? 'top' : t.rounds.length ? 'swiss' : 'registration'
}

/** Nome da mesa: "Bye", o nome dado a ela ("Final", "Consolação") ou "Mesa N". */
export function podTitle(pod: Pod): string {
  return pod.bye ? 'Bye' : pod.label ?? `Mesa ${pod.table}`
}

/** Onde o torneio está: "Rodada 2 de 4", "Rodada 1 de 3" (Playoffs), "Semifinal", "Finais". */
export function roundProgress(t: Tournament, round: Round): string {
  if (round.stage !== 'swiss') return round.label
  return `${round.label} de ${isPlayoffs(t) ? PLAYOFFS_ROUNDS : t.settings.swissRounds}`
}

/** Etapa de uma rodada para o tempo: rodadas, semifinal do top cut ou final (no Playoffs, as finais). */
export function timeStageOf(round?: { stage: Round['stage']; label?: string }): TimeStage {
  if (!round || round.stage !== 'top') return 'rounds'
  return round.label === 'Semifinal' ? 'semifinal' : 'final'
}

/**
 * Tempo da rodada em minutos, ou `undefined` quando a etapa dela não tem limite:
 * o timer conta a partir de 00:00. Sem rodada, vale o tempo das rodadas.
 */
export function roundTimeLimit(t: Tournament, round?: { stage: Round['stage']; label?: string }): number | undefined {
  const stage = timeStageOf(round)
  if (isUntimed(t.settings, stage)) return undefined
  return stage === 'rounds' ? t.settings.roundMinutes : t.settings.topCutMinutes
}

/** Tempo das rodadas para resumos: "60 min" ou "sem limite de tempo". */
export function roundsTimeLabel(t: Tournament): string {
  const minutes = roundTimeLimit(t)
  return minutes === undefined ? 'sem limite de tempo' : `${minutes} min`
}

/** "4 rodadas de 60 min", "4 rodadas sem limite de tempo" ou "Playoffs · 2 rodadas e finais, sem limite de tempo". */
export function roundsSummary(t: Tournament): string {
  const s = t.settings
  const minutes = roundTimeLimit(t)
  if (isPlayoffs(t)) {
    return minutes === undefined
      ? `Playoffs · ${PLAYOFFS_ROUNDS - 1} rodadas e finais, sem limite de tempo`
      : `Playoffs · ${PLAYOFFS_ROUNDS - 1} rodadas de ${minutes} min e finais`
  }
  const rounds = `${s.swissRounds} ${s.swissRounds === 1 ? 'rodada' : 'rodadas'}`
  return minutes === undefined ? `${rounds} sem limite de tempo` : `${rounds} de ${minutes} min`
}

/** Top cut que vale para o torneio (o Playoffs não tem top cut: as finais fazem parte dele). */
export function topCutSize(t: Tournament): TopCutSize {
  return isPlayoffs(t) ? 0 : effectiveTopCut(t.settings.topCut, activePlayers(t).length)
}

export function playerName(t: Tournament, id: string): string {
  return t.players.find(p => p.id === id)?.name ?? '—'
}
