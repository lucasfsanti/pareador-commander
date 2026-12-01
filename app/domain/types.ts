export type PlayerSource = 'manual' | 'csv' | 'eventlink'

export interface Player {
  id: string
  name: string
  email?: string
  commander?: string
  /** Id do jogador na origem (ex.: personaId do EventLink), usado para evitar duplicatas. */
  externalId?: string
  source: PlayerSource
  /** Desempate final estável, sorteado na inscrição. */
  seed: number
  /** Número da última rodada suíça que o jogador jogou antes de sair do torneio. */
  droppedAfterRound?: number
}

/**
 * Resultado de uma mesa de Commander multiplayer:
 * - win: um único vencedor, os demais perdem;
 * - draw: os jogadores listados empatam, os demais (eliminados antes) perdem.
 */
export type PodResult =
  | { kind: 'win'; winnerId: string }
  | { kind: 'draw'; drawIds: string[] }

export interface Pod {
  table: number
  /** Em ordem de assento: índice 0 joga primeiro. */
  playerIds: string[]
  result?: PodResult
}

export type RoundStage = 'swiss' | 'top'

export interface Round {
  number: number
  stage: RoundStage
  label: string
  pods: Pod[]
  /** Jogadores que avançam direto para a próxima fase do top cut (ex.: seeds 1 e 2 no top 10). */
  advancedIds?: string[]
  startedAt?: string
}

export interface PointsConfig {
  win: number
  draw: number
  loss: number
}

export type TopCutSize = 0 | 4 | 10 | 16

export interface TournamentSettings {
  name: string
  date: string
  roundMinutes: number
  swissRounds: number
  topCut: TopCutSize
  points: PointsConfig
  /** Piso aplicado ao aproveitamento de cada oponente no cálculo do OW%. */
  opponentWinFloor: number
}

export type TournamentStatus = 'registration' | 'swiss' | 'top' | 'finished'

export interface Tournament {
  id: string
  createdAt: string
  settings: TournamentSettings
  players: Player[]
  rounds: Round[]
  status: TournamentStatus
  /** Seeds congelados no fim do suíço (ids na ordem de classificação). */
  topCutSeeds?: string[]
  championId?: string
  eventLinkEventId?: string
}

export interface Standing {
  rank: number
  player: Player
  points: number
  wins: number
  draws: number
  losses: number
  matches: number
  /** Aproveitamento: pontos / pontos possíveis. */
  winRate: number
  /** Média do aproveitamento dos oponentes (com piso). */
  opponentWinRate: number
  dropped: boolean
}

export type Rng = () => number
