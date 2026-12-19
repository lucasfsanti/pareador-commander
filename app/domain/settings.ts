import { normalizeTags } from '@countergamehouse/libs/evento/tags'
import type { IncompletePods, PairingMethod, ScoringConfig, ScoringType, SeatingMethod, TimeStage, TopCutSize, TournamentSettings } from './types'

export const DEFAULT_SETTINGS: TournamentSettings = {
  name: 'Torneio de Commander',
  date: new Date().toISOString().slice(0, 10),
  roundMinutes: 60,
  topCutMinutes: 90,
  swissRounds: 4,
  pairing: { method: 'swiss', incompletePods: 'threes', seating: 'balanced', avoidRematches: true },
  scoring: { type: 'wdl', win: 5, draw: 1, loss: 0, placement: [4, 3, 2, 1, 0], bye: 5 },
  topCut: 0,
  opponentWinFloor: 0.25,
  tags: [],
}

export const PAIRING_METHOD_OPTIONS: { value: PairingMethod; label: string; description: string }[] = [
  { value: 'swiss', label: 'Suíço', description: 'Rodada 1 sorteada; depois, mesas com pontuação parecida.' },
  { value: 'random', label: 'Aleatório', description: 'Mesas sorteadas a cada rodada (bom para eventos casuais).' },
  {
    value: 'playoffs',
    label: 'Playoffs',
    description: 'Exatamente 8 jogadores: 2 mesas de 4 e depois 2 mesas de 3 classificam 4 para a final; os outros 4 jogam a consolação.',
  },
]

export const INCOMPLETE_POD_OPTIONS: { value: IncompletePods; label: string; description: string }[] = [
  { value: 'threes', label: 'Mesas de 3', description: 'Ninguém fica de fora: completa com mesas de 3 jogadores.' },
  { value: 'byes', label: 'Byes (folga)', description: 'Só mesas de 4; quem sobra recebe bye (pontos configuráveis).' },
]

export const SEATING_OPTIONS: { value: SeatingMethod; label: string; description: string }[] = [
  { value: 'balanced', label: 'Equilibrada', description: 'Quem jogou mais vezes por último ganha prioridade para começar.' },
  { value: 'random', label: 'Sorteada', description: 'Ordem de assento sorteada a cada mesa.' },
]

export const SCORING_TYPE_OPTIONS: { value: ScoringType; label: string; description: string }[] = [
  { value: 'wdl', label: 'Vitória / empate / derrota', description: 'Um vencedor por mesa ou empate entre os sobreviventes.' },
  { value: 'placement', label: 'Por colocação', description: 'Pontos pela ordem de eliminação (1º, 2º, 3º, 4º).' },
]

export const SCORING_PRESETS: { label: string; scoring: Partial<ScoringConfig> }[] = [
  { label: 'cEDH (5 / 1 / 0)', scoring: { type: 'wdl', win: 5, draw: 1, loss: 0, bye: 5 } },
  { label: 'Clássico (3 / 1 / 0)', scoring: { type: 'wdl', win: 3, draw: 1, loss: 0, bye: 3 } },
  { label: 'Colocação (4 / 3 / 2 / 1)', scoring: { type: 'placement', placement: [4, 3, 2, 1, 0], bye: 3 } },
]

/** Modelo de pontuação que corresponde à configuração atual (para destacar o botão). */
export function matchingPreset(scoring: ScoringConfig): (typeof SCORING_PRESETS)[number] | undefined {
  return SCORING_PRESETS.find((preset) => {
    const p = preset.scoring
    if (p.type !== scoring.type) return false
    if (scoring.type === 'placement') return p.placement!.slice(0, 4).every((v, i) => v === scoring.placement[i])
    return p.win === scoring.win && p.draw === scoring.draw && p.loss === scoring.loss
  })
}

export const TOP_CUT_OPTIONS: { value: TopCutSize; label: string }[] = [
  { value: 0, label: 'Sem top cut' },
  { value: 4, label: 'Top 4 (mesa final)' },
  { value: 10, label: 'Top 10 (2 semis + seeds 1–2 na final)' },
  { value: 16, label: 'Top 16 (4 semis + final)' },
]

export const TIME_STAGES: TimeStage[] = ['rounds', 'semifinal', 'final']

type TimeSettings = Pick<TournamentSettings, 'untimedStages' | 'pairing' | 'topCut'>

/** Etapas que o torneio tem: rodadas sempre; semifinais no Top 10 e no Top 16; final com top cut ou no Playoffs. */
export function timeStagesOf(settings: Pick<TournamentSettings, 'pairing' | 'topCut'>): TimeStage[] {
  if (settings.pairing.method === 'playoffs') return ['rounds', 'final']
  if (settings.topCut === 10 || settings.topCut === 16) return ['rounds', 'semifinal', 'final']
  return settings.topCut ? ['rounds', 'final'] : ['rounds']
}

/** Etapas sem limite de tempo. Sem escolha salva: nenhuma, e no Playoffs todas (decisão do Lucas, 2026-12-19). */
export function untimedStagesOf(settings: TimeSettings): TimeStage[] {
  return settings.untimedStages ?? (settings.pairing.method === 'playoffs' ? [...TIME_STAGES] : [])
}

export function isUntimed(settings: TimeSettings, stage: TimeStage): boolean {
  return untimedStagesOf(settings).includes(stage)
}

/** Liga ou desliga o "sem limite" de uma etapa (a escolha passa a ficar salva). */
export function setUntimed(settings: TimeSettings, stage: TimeStage, untimed: boolean): void {
  const current = untimedStagesOf(settings).filter(s => s !== stage)
  settings.untimedStages = TIME_STAGES.filter(s => (s === stage ? untimed : current.includes(s)))
}

/** O torneio todo sem limite: todas as etapas que ele tem. */
export function isFullyUntimed(settings: TimeSettings): boolean {
  return timeStagesOf(settings).every(s => isUntimed(settings, s))
}

/** Etapas do top cut que o torneio tem (semifinais e final; no Playoffs, as finais). */
export function topCutStagesOf(settings: Pick<TournamentSettings, 'pairing' | 'topCut'>): TimeStage[] {
  return timeStagesOf(settings).filter(s => s !== 'rounds')
}

/** Todo o top cut sem limite (falso quando não há top cut). */
export function isTopCutUntimed(settings: TimeSettings): boolean {
  const stages = topCutStagesOf(settings)
  return stages.length > 0 && stages.every(s => isUntimed(settings, s))
}

/** Liga ou desliga o "sem limite" em todas as etapas do top cut de uma vez; as rodadas ficam como estão. */
export function setTopCutUntimed(settings: TimeSettings, untimed: boolean): void {
  const rounds = isUntimed(settings, 'rounds')
  settings.untimedStages = TIME_STAGES.filter(s => (s === 'rounds' ? rounds : untimed))
}

/** Liga ou desliga o "sem limite" em todas as etapas de uma vez. */
export function setFullyUntimed(settings: TimeSettings, untimed: boolean): void {
  settings.untimedStages = untimed ? [...TIME_STAGES] : []
}

/** Limite automático de pair-down: vitória + empate (5/1/0 → 6; 3/1/0 → 4); por colocação, 1º − 3º. */
export function defaultPairDownGap(scoring: ScoringConfig): number {
  if (scoring.type === 'placement') return Math.max(0, (scoring.placement[0] ?? 0) - (scoring.placement[2] ?? 0))
  return scoring.win + scoring.draw
}

/** Maior diferença de pontos permitida entre quem desce de mesa e quem sobe no lugar dele. */
export function pairDownLimit(settings: Pick<TournamentSettings, 'pairing' | 'scoring'>): number {
  return settings.pairing.maxPairDownGap ?? defaultPairDownGap(settings.scoring)
}

/** Pontos de uma vitória / 1º lugar (base do aproveitamento). */
export function maxMatchPoints(scoring: ScoringConfig): number {
  return scoring.type === 'placement' ? Math.max(...scoring.placement) : scoring.win
}

type LegacySettings = Partial<TournamentSettings> & {
  points?: { win: number; draw: number; loss: number }
  /** Turnos extras após o tempo (removido). */
  extraTurns?: number
}

/** Completa configurações antigas/parciais com os padrões (migração de backups). */
export function normalizeSettings(input: LegacySettings = {}): TournamentSettings {
  const legacyPoints = input.points
  const scoring: ScoringConfig = {
    ...DEFAULT_SETTINGS.scoring,
    ...(legacyPoints ? { ...legacyPoints, bye: legacyPoints.win } : {}),
    ...input.scoring,
  }
  const placement = [...scoring.placement]
  while (placement.length < 5) placement.push(0)
  const { points: _points, extraTurns: _extraTurns, ...rest } = input
  return {
    ...DEFAULT_SETTINGS,
    ...rest,
    pairing: { ...DEFAULT_SETTINGS.pairing, ...input.pairing },
    scoring: { ...scoring, placement },
    topCutMinutes: input.topCutMinutes ?? input.roundMinutes ?? DEFAULT_SETTINGS.topCutMinutes,
    ...(input.untimedStages ? { untimedStages: TIME_STAGES.filter(s => input.untimedStages!.includes(s)) } : {}),
    tags: normalizeTags(input.tags),
  }
}
