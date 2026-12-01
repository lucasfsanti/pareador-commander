import type { Pod, PodResult, Round, TopCutSize } from './types'

/**
 * Formatos de top cut usuais em cEDH (mesas de 4):
 * - Top 4: mesa final direta.
 * - Top 10: seeds 1 e 2 vão direto à final; 3–10 jogam duas semifinais
 *   (3·6·7·10 e 4·5·8·9) e os vencedores completam a final.
 * - Top 16: quatro semifinais (1·8·9·16, 2·7·10·15, 3·6·11·14, 4·5·12·13);
 *   os quatro vencedores fazem a final.
 * Em empate no top cut, avança o melhor seed entre os empatados.
 */
const BRACKETS: Record<Exclude<TopCutSize, 0 | 4>, { pods: number[][]; byes: number[] }> = {
  10: { pods: [[3, 6, 7, 10], [4, 5, 8, 9]], byes: [1, 2] },
  16: { pods: [[1, 8, 9, 16], [2, 7, 10, 15], [3, 6, 11, 14], [4, 5, 12, 13]], byes: [] },
}

export const TOP_CUT_OPTIONS: { value: TopCutSize; label: string }[] = [
  { value: 0, label: 'Sem top cut' },
  { value: 4, label: 'Top 4 (mesa final)' },
  { value: 10, label: 'Top 10 (2 semis + seeds 1–2 na final)' },
  { value: 16, label: 'Top 16 (4 semis + final)' },
]

/** Maior top cut configurável que cabe no número de jogadores ativos. */
export function effectiveTopCut(requested: TopCutSize, activePlayers: number): TopCutSize {
  const sizes: TopCutSize[] = [16, 10, 4]
  return sizes.find(s => s <= requested && s <= activePlayers) ?? 0
}

function bySeed(ids: string[], seeds: string[]): string[] {
  return [...ids].sort((a, b) => seeds.indexOf(a) - seeds.indexOf(b))
}

/** Primeira rodada do top cut. `seeds` são os ids na ordem de classificação. */
export function buildFirstTopRound(size: Exclude<TopCutSize, 0>, seeds: string[], number: number): Round {
  if (size === 4) {
    return { number, stage: 'top', label: 'Final', pods: [{ table: 1, playerIds: seeds.slice(0, 4) }] }
  }
  const bracket = BRACKETS[size]
  const pods: Pod[] = bracket.pods.map((seedNumbers, i) => ({
    table: i + 1,
    playerIds: seedNumbers.map(n => seeds[n - 1]!),
  }))
  return {
    number,
    stage: 'top',
    label: 'Semifinal',
    pods,
    advancedIds: bracket.byes.map(n => seeds[n - 1]!),
  }
}

/** Quem avança de uma mesa do top cut (empate → melhor seed). */
export function podAdvancer(result: PodResult, seeds: string[]): string {
  if (result.kind === 'win') return result.winnerId
  return bySeed(result.drawIds, seeds)[0]!
}

/** Monta a final a partir de uma semifinal completa, ou `null` se `round` já era a final. */
export function buildNextTopRound(round: Round, seeds: string[]): Round | null {
  if (round.label === 'Final') return null
  const winners = round.pods.map((pod) => {
    if (!pod.result) throw new Error(`Mesa ${pod.table} ainda sem resultado.`)
    return podAdvancer(pod.result, seeds)
  })
  const finalists = bySeed([...(round.advancedIds ?? []), ...winners], seeds)
  return { number: round.number + 1, stage: 'top', label: 'Final', pods: [{ table: 1, playerIds: finalists }] }
}
