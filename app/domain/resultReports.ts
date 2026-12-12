/**
 * Resultados lançados pelos próprios jogadores (issue #25).
 *
 * Regra (decisão de 2026-12-12, substitui "nada vale sem o organizador"):
 * - qualquer jogador da mesa, pela conta dele, lança o resultado da mesa na
 *   rodada em andamento (`report_result` no banco);
 * - os outros jogadores da mesa veem o lançamento e podem confirmar (lançar o
 *   mesmo resultado) ou lançar outro;
 * - sem contestação, o resultado vale sozinho: o app do organizador aplica no
 *   torneio local quando busca os lançamentos (`applyPlayerReports`);
 * - lançar um resultado diferente é contestar: a mesa volta a ficar sem
 *   resultado até o organizador escolher uma das versões (ou lançar outra).
 *   Dá para contestar enquanto a rodada não acaba;
 * - depois que o organizador lança a mesa, os lançamentos não mudam mais nada.
 *
 * Aqui ficam só as regras, sem Vue nem Supabase: quais lançamentos valem para
 * uma mesa, como agrupá-los por resultado, como aplicá-los e como descrevê-los.
 */
import { currentRound, playerName, reportResult, resultProblem } from './tournament'
import type { Pod, PodResult, Round, Tournament } from './types'

/** Um lançamento de jogador (linha de `result_reports`). */
export interface ResultReport {
  round: number
  table: number
  /** Inscrição de quem lançou (`Player.id`). */
  entryId: string
  result: PodResult
  /** Última vez que o jogador lançou ou trocou o resultado. */
  updatedAt: string
}

/** Uma versão do resultado e quem lançou essa versão (do primeiro ao último). */
export interface ReportGroup {
  result: PodResult
  /** Inscrições de quem lançou, na ordem em que lançaram. */
  entryIds: string[]
}

export interface PodReports {
  /** Versões lançadas: a mais apoiada primeiro (empate: a lançada primeiro). */
  groups: ReportGroup[]
  /** Há mais de uma versão. */
  divergent: boolean
  /** Algum lançamento é diferente do resultado que o organizador já lançou. */
  disagreesWithResult: boolean
}

/** Forma canônica de um resultado, para comparar (empate em qualquer ordem é o mesmo). */
export function resultKey(result: PodResult): string {
  switch (result.kind) {
    case 'win': return `win:${result.winnerId}`
    case 'draw': return `draw:${[...result.drawIds].sort().join(',')}`
    case 'ranking': return `ranking:${result.order.join(',')}`
    case 'bye': return 'bye'
  }
}

export function sameResult(a: PodResult | undefined, b: PodResult | undefined): boolean {
  return !!a && !!b && resultKey(a) === resultKey(b)
}

/**
 * O lançamento vale para esta mesa? Precisa ser da rodada e da mesa, de quem
 * senta nela e com um resultado que o organizador poderia lançar (mesma regra
 * de `reportResult`). Isso descarta lançamentos de um pareamento desfeito.
 */
export function validReport(t: Tournament, round: Round, pod: Pod, report: ResultReport): boolean {
  if (pod.bye || report.round !== round.number || report.table !== pod.table) return false
  if (!pod.playerIds.includes(report.entryId)) return false
  return !resultProblem(t, round, pod, report.result)
}

/** Lançamentos válidos desta mesa, agrupados por resultado. */
export function podReports(t: Tournament, round: Round, pod: Pod, reports: ResultReport[]): PodReports {
  const valid = reports
    .filter(r => validReport(t, round, pod, r))
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
  const groups: ReportGroup[] = []
  for (const r of valid) {
    const group = groups.find(g => sameResult(g.result, r.result))
    if (group) group.entryIds.push(r.entryId)
    else groups.push({ result: r.result, entryIds: [r.entryId] })
  }
  // Estável: com o mesmo número de lançamentos, fica na frente a versão lançada primeiro.
  groups.sort((a, b) => b.entryIds.length - a.entryIds.length)
  return {
    groups,
    divergent: groups.length > 1,
    disagreesWithResult: !!pod.result && groups.some(g => !sameResult(g.result, pod.result)),
  }
}

/**
 * Mesas da rodada atual que esperam o organizador: com lançamentos dos
 * jogadores e sem resultado. Depois de `applyPlayerReports`, são as contestadas.
 */
export function pendingTables(t: Tournament, reports: ResultReport[]): number[] {
  const round = currentRound(t)
  if (!round || t.status === 'finished' || t.status === 'registration') return []
  return round.pods
    .filter(pod => !pod.result && podReports(t, round, pod, reports).groups.length > 0)
    .map(pod => pod.table)
}

/** O que `applyPlayerReports` mudou, por mesa. */
export interface AppliedReports {
  /** Mesas que receberam (ou trocaram) o resultado lançado pelos jogadores. */
  applied: number[]
  /** Mesas com resultado dos jogadores que alguém contestou: voltam a ficar sem resultado. */
  contested: number[]
  /** Mesas com resultado dos jogadores cujo lançamento foi desfeito. */
  withdrawn: number[]
}

/**
 * Aplica no torneio os resultados que os jogadores lançaram na rodada atual,
 * sem o organizador confirmar:
 * - uma versão só (quem lançou + quem confirmou): vira o resultado da mesa;
 * - versões diferentes (contestação): a mesa fica sem resultado, à espera do
 *   organizador;
 * - nenhum lançamento: some o resultado que tinha vindo dos jogadores.
 * Mesa com resultado lançado pelo organizador não muda.
 */
export function applyPlayerReports(t: Tournament, reports: ResultReport[]): AppliedReports {
  const changes: AppliedReports = { applied: [], contested: [], withdrawn: [] }
  const round = currentRound(t)
  if (!round || (t.status !== 'swiss' && t.status !== 'top')) return changes
  for (const pod of round.pods) {
    if (pod.bye || (pod.result && pod.resultBy !== 'players')) continue
    const { groups, divergent } = podReports(t, round, pod, reports)
    if (divergent) {
      if (!pod.result) continue
      reportResult(t, round.number, pod.table, undefined)
      changes.contested.push(pod.table)
    }
    else if (groups[0]) {
      if (pod.result && sameResult(pod.result, groups[0].result)) continue
      reportResult(t, round.number, pod.table, groups[0].result, { byPlayers: true })
      changes.applied.push(pod.table)
    }
    else if (pod.result) {
      reportResult(t, round.number, pod.table, undefined)
      changes.withdrawn.push(pod.table)
    }
  }
  return changes
}

/** Texto curto do resultado: "Vitória de Ana", "Empate: Ana e Bia", "1º Ana · 2º Bia · …". */
export function describeResult(t: Tournament, result: PodResult): string {
  const name = (id: string) => playerName(t, id)
  switch (result.kind) {
    case 'win': return `Vitória de ${name(result.winnerId)}`
    case 'draw': return `Empate: ${joinNames(result.drawIds.map(name))}`
    case 'ranking': return result.order.map((id, i) => `${i + 1}º ${name(id)}`).join(' · ')
    case 'bye': return 'Bye'
  }
}

/** "Ana", "Ana e Bia", "Ana, Bia e Caio". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
}

/** Quem lançou esta versão, para o organizador: "lançado por Ana · Bia confirmou". */
export function describeReporters(t: Tournament, group: ReportGroup): string {
  const [first, ...others] = group.entryIds.map(id => playerName(t, id))
  if (!others.length) return `lançado por ${first}`
  return `lançado por ${first} · ${joinNames(others)} ${others.length === 1 ? 'confirmou' : 'confirmaram'}`
}
