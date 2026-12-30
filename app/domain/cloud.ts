/**
 * Conversão do torneio (documento usado no app) para o formato salvo no
 * Supabase. Puro e testado: a página só chama `toCloudPayload` e envia o
 * resultado para a função `save_tournament` do banco.
 */
import { finalStandings, outcomeFor, placementOf } from './standings'
import { commandersArePublic } from './secrecy'
import type { Player, PodResult, RoundStage, Tournament, TournamentStatus } from './types'

/** Impressão digital do conteúdo do torneio, para saber o que mudou desde o último envio. */
export { contentHash } from '@countergamehouse/libs/nuvem/contentHash'
/** Comandantes só ficam públicos depois que a 1ª rodada é sorteada (`domain/secrecy.ts`). */
export { commandersArePublic }

/**
 * Jogador como aparece para o público: sem e-mail nem id externo (EventLink); o
 * comandante só depois do sorteio da 1ª rodada; a lista e o link do deck só
 * depois do fim do torneio.
 */
export type PublicPlayer = Omit<Player, 'email' | 'externalId'>
export type PublicTournament = Omit<Tournament, 'players'> & { players: PublicPlayer[] }

export interface CloudEntry {
  /** Mesmo id do jogador no torneio (`Player.id`). */
  id: string
  /** Jogador do cadastro do site, quando a inscrição está ligada a uma conta. */
  player_id: string | null
  name: string
  /** Privado: usado só para ligar a inscrição ao cadastro do jogador. */
  email: string | null
  /** Privado: id do jogador no EventLink, também usado para ligar ao cadastro. */
  external_id: string | null
  /** Só vai para o banco depois do sorteio da 1ª rodada: antes disso os comandantes são secretos. */
  commander: string | null
  /** Só vai para o banco com o torneio encerrado: antes disso as listas são secretas. */
  decklist: string | null
  /** Link do deck num site de listas: secreto como a lista, só vai com o torneio encerrado. */
  deck_url: string | null
  dropped_after_round: number | null
  rank: number
  points: number
  wins: number
  draws: number
  losses: number
  byes: number
  matches: number
  win_rate: number
  opponent_win_rate: number
  /** Posição no top cut (1 = melhor seed), se entrou. */
  top_cut_seed: number | null
  champion: boolean
}

export type SeatOutcome = 'win' | 'draw' | 'loss' | 'bye'

export interface CloudSeat {
  entry_id: string
  /** 1 = joga primeiro. */
  seat: number
  outcome: SeatOutcome | null
  placement: number | null
}

export interface CloudMatch {
  round_number: number
  stage: RoundStage
  label: string
  table_number: number
  bye: boolean
  result: PodResult | null
  started_at: string | null
  seats: CloudSeat[]
}

export interface CloudPayload {
  tournament: {
    id: string
    name: string
    date: string
    status: TournamentStatus
    created_at: string
    player_count: number
    champion_entry_id: string | null
    /** Documento sem dados pessoais, lido pelas páginas públicas. */
    data: PublicTournament
  }
  /** Documento completo (com e-mails), visível só para organizadores. */
  doc: Tournament
  entries: CloudEntry[]
  matches: CloudMatch[]
}

/** Listas dos decks só ficam públicas depois que o torneio termina. */
export function listsArePublic(t: Pick<Tournament, 'status'>): boolean {
  return t.status === 'finished'
}

/**
 * Para onde vai quem abre o link público de um torneio (`/eventos/:id`).
 * Com o site configurado, todo mundo fica na página pública, inclusive o
 * organizador, que pode se inscrever como qualquer jogador. Sem o site não
 * existe página pública: o torneio deste navegador abre na página de organizador.
 */
export function publicLinkRedirect(id: string, opts: { cloudEnabled: boolean; localIds: readonly string[] }): string | undefined {
  if (opts.cloudEnabled) return undefined
  return opts.localIds.includes(id) ? `/torneio/${id}` : undefined
}

export function publicTournament(t: Tournament): PublicTournament {
  const lists = listsArePublic(t)
  const commanders = commandersArePublic(t)
  // O foco das artes é guardado pelo nome da carta: antes do sorteio, ele também revelaria os comandantes.
  const { artFocus, ...base } = t
  return {
    ...base,
    ...(commanders && artFocus ? { artFocus } : {}),
    players: t.players.map(({ email: _email, externalId: _externalId, commander, decklist, deckUrl, ...rest }) => ({
      ...rest,
      ...(commanders && commander ? { commander } : {}),
      ...(lists && decklist ? { decklist } : {}),
      ...(lists && deckUrl ? { deckUrl } : {}),
    })),
  }
}

export function toCloudPayload(t: Tournament): CloudPayload {
  // Posição final: campeão em 1º, depois finalistas e top cut (pela ordem do suíço), depois os demais.
  const standings = new Map(finalStandings(t).map(s => [s.player.id, s]))
  // `topCutSeeds` guarda a classificação inteira no fim do suíço; só entrou no top quem jogou (ou avançou direto) nele.
  const seeds = t.topCutSeeds ?? []
  const inTopCut = new Set(t.rounds.filter(r => r.stage === 'top').flatMap(r => [...r.pods.flatMap(p => p.playerIds), ...(r.advancedIds ?? [])]))

  const lists = listsArePublic(t)
  const commanders = commandersArePublic(t)
  const entries: CloudEntry[] = t.players.map((p) => {
    const s = standings.get(p.id)!
    const seed = inTopCut.has(p.id) ? seeds.indexOf(p.id) : -1
    return {
      id: p.id,
      player_id: p.playerId ?? null,
      name: p.name,
      email: p.email?.trim().toLowerCase() || null,
      external_id: p.externalId ?? null,
      commander: commanders ? p.commander ?? null : null,
      decklist: lists ? p.decklist ?? null : null,
      deck_url: lists ? p.deckUrl ?? null : null,
      dropped_after_round: p.droppedAfterRound ?? null,
      rank: s.rank,
      points: s.points,
      wins: s.wins,
      draws: s.draws,
      losses: s.losses,
      byes: s.byes,
      matches: s.matches,
      win_rate: s.winRate,
      opponent_win_rate: s.opponentWinRate,
      top_cut_seed: seed >= 0 ? seed + 1 : null,
      champion: t.championId === p.id,
    }
  })

  const entryIds = new Set(t.players.map(p => p.id))
  const matches: CloudMatch[] = t.rounds.flatMap(round => round.pods.map(pod => ({
    round_number: round.number,
    stage: round.stage,
    // Mesa com nome próprio (Playoffs: "Final" e "Consolação"); o banco acha os finalistas pelo nome "Final".
    label: pod.label ?? round.label,
    table_number: pod.table,
    bye: !!pod.bye,
    result: pod.result ?? null,
    started_at: round.startedAt ?? null,
    seats: pod.playerIds.filter(id => entryIds.has(id)).map((id, i) => ({
      entry_id: id,
      seat: i + 1,
      outcome: pod.result ? outcomeFor(pod.result, id) : null,
      placement: pod.result ? placementOf(pod.result, id) ?? null : null,
    })),
  })))

  return {
    tournament: {
      id: t.id,
      name: t.settings.name,
      date: t.settings.date,
      status: t.status,
      created_at: t.createdAt,
      player_count: t.players.length,
      champion_entry_id: t.championId ?? null,
      data: publicTournament(t),
    },
    doc: t,
    entries,
    matches,
  }
}

