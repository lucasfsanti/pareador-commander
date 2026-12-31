/** manual: digitado pelo organizador · csv: lista importada · eventlink: importado do EventLink · online: o próprio jogador se inscreveu no site. */
export type PlayerSource = 'manual' | 'csv' | 'eventlink' | 'online'

export interface Player {
  id: string
  name: string
  /** E-mail (de preferência o da Wizards Account, para exportar ao EventLink). */
  email?: string
  /** Comandante(s), extraído(s) da lista ou digitado(s). */
  commander?: string
  /** Lista do deck no formato do MTG Arena, como foi colada. */
  decklist?: string
  /** Link do deck num site de listas (Moxfield, Archidekt, LigaMagic…). Veja `domain/deckUrl.ts`. */
  deckUrl?: string
  /** Id do jogador na origem (ex.: personaId do EventLink), usado para evitar duplicatas. */
  externalId?: string
  source: PlayerSource
  /** Id do jogador no cadastro do site (histórico online), quando ligado a uma conta. */
  playerId?: string
  /** `updated_at` da inscrição online já aplicada (para saber quando o jogador mudou a lista). */
  registrationUpdatedAt?: string
  /** Desempate final estável, sorteado na inscrição. */
  seed: number
  /** Número da última rodada suíça que o jogador jogou antes de sair do torneio. */
  droppedAfterRound?: number
}

/**
 * Resultado de uma mesa de Commander multiplayer:
 * - win: um único vencedor, os demais perdem;
 * - draw: os jogadores listados empatam, os demais (eliminados antes) perdem;
 * - ranking: ordem de colocação (1º primeiro), para pontuação por colocação;
 * - bye: mesa de um jogador só (folga), pontuada com `scoring.bye`.
 */
export type PodResult =
  | { kind: 'win'; winnerId: string }
  | { kind: 'draw'; drawIds: string[] }
  | { kind: 'ranking'; order: string[] }
  | { kind: 'bye' }

export interface Pod {
  table: number
  /** Nome da mesa no lugar de "Mesa N" (Playoffs: "Final" e "Consolação"). */
  label?: string
  /** Em ordem de assento: índice 0 joga primeiro. */
  playerIds: string[]
  result?: PodResult
  /**
   * `players`: o resultado veio dos lançamentos dos jogadores, sem contestação,
   * e o app do organizador aplicou sozinho (`applyPlayerReports`). Enquanto a
   * rodada não acaba, os jogadores ainda podem contestar. Sem o campo, quem
   * lançou foi o organizador.
   */
  resultBy?: 'players'
  bye?: boolean
}

export type RoundStage = 'swiss' | 'top'

export interface Round {
  number: number
  stage: RoundStage
  label: string
  pods: Pod[]
  /** Jogadores que avançam direto para a próxima fase (seeds 1 e 2 no top 10; no Playoffs, os vencedores da rodada 1). */
  advancedIds?: string[]
  startedAt?: string
}

/**
 * suíço: agrupa por pontuação · aleatório: sorteia as mesas a cada rodada ·
 * playoffs: 8 jogadores, duas rodadas classificatórias e as finais (`domain/playoffs.ts`).
 */
export type PairingMethod = 'swiss' | 'random' | 'playoffs'
/** Quando o número de jogadores não é múltiplo de 4: mesas de 3 ou folgas (byes). */
export type IncompletePods = 'threes' | 'byes'
/** Ordem de assento: equilibrada pelo histórico ou sorteada. */
export type SeatingMethod = 'balanced' | 'random'

export interface PairingConfig {
  method: PairingMethod
  incompletePods: IncompletePods
  seating: SeatingMethod
  avoidRematches: boolean
  /**
   * Pair-down: maior diferença de pontos permitida entre quem desce de mesa e
   * quem sobe no lugar dele (para evitar reencontros). Ausente = automático
   * (`pairDownLimit`: vitória + empate; por colocação, 1º − 3º).
   */
  maxPairDownGap?: number
}

/** wdl: vitória/empate/derrota · placement: pontos pela colocação na mesa. */
export type ScoringType = 'wdl' | 'placement'

export interface ScoringConfig {
  type: ScoringType
  win: number
  draw: number
  loss: number
  /** Pontos por colocação: [1º, 2º, 3º, 4º, 5º]. */
  placement: number[]
  bye: number
}

export type TopCutSize = 0 | 4 | 10 | 16

/**
 * Etapa do torneio para o tempo: as rodadas (suíço, aleatório ou rodadas 1 e 2
 * do Playoffs), as semifinais do top cut e a final (ou as finais do Playoffs).
 */
export type TimeStage = 'rounds' | 'semifinal' | 'final'

/** Níveis de exigência na inscrição, do mais livre ao mais exigente. */
export type DeckRequirement = 'none' | 'commander' | 'decklist'

export interface TournamentSettings {
  name: string
  date: string
  roundMinutes: number
  /** Duração das rodadas do top cut (semifinais e final). */
  topCutMinutes: number
  /**
   * Etapas sem limite de tempo: o timer começa em 00:00 e conta para cima.
   * Ausente: nenhuma, e no Playoffs todas (backups antigos continuam iguais).
   */
  untimedStages?: TimeStage[]
  swissRounds: number
  pairing: PairingConfig
  scoring: ScoringConfig
  topCut: TopCutSize
  /** Piso aplicado ao aproveitamento de cada oponente no cálculo do OW%. */
  opponentWinFloor: number
  /** Tags do torneio (ex.: cEDH, Bracket 3, Liga Mensal): separa estatísticas e filtra o histórico. Veja `@countergamehouse/libs/evento/tags`. */
  tags?: string[]
  /**
   * O que é obrigatório na inscrição: nada (`none`, livre), o comandante, ou a
   * lista do deck e o comandante (`decklist`). Ausente: livre. Veja `domain/requirements.ts`.
   */
  deckRequirement?: DeckRequirement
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
  /** Foco das artes ajustado à mão (chave = nome da carta normalizado), levado junto no backup. */
  artFocus?: Record<string, { fx: number; fy: number }>
}

export interface Standing {
  /** Posição: na classificação do suíço (`computeStandings`) ou na final (`finalStandings`). */
  rank: number
  /** Posição no suíço; preenchida por `finalStandings`. */
  swissRank?: number
  player: Player
  points: number
  wins: number
  draws: number
  losses: number
  byes: number
  matches: number
  /** Aproveitamento: pontos / pontos máximos possíveis. */
  winRate: number
  /** Média do aproveitamento dos oponentes (com piso). */
  opponentWinRate: number
  dropped: boolean
}

export type { Rng } from '@countergamehouse/libs/evento/random'
