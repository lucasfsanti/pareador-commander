/**
 * Resultados lançados pelos próprios jogadores (issue #25).
 *
 * Regra:
 * - qualquer jogador da mesa, pela conta dele, lança o resultado da mesa na
 *   rodada em andamento (`report_result` no banco);
 * - os outros jogadores da mesa veem o lançamento e podem concordar (lançar o
 *   mesmo resultado) ou lançar outro;
 * - nada vale sozinho: o organizador confirma uma das versões (ou lança outra)
 *   no app dele. Os lançamentos nunca mudam o torneio local por conta própria.
 *
 * Aqui ficam só as regras, sem Vue nem Supabase: quais lançamentos valem para
 * uma mesa, como agrupá-los por resultado e como descrevê-los.
 */
import { currentRound, playerName, resultProblem } from './tournament'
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

/** Mesas da rodada atual com lançamentos dos jogadores à espera do organizador (sem resultado lançado). */
export function pendingTables(t: Tournament, reports: ResultReport[]): number[] {
  const round = currentRound(t)
  if (!round || t.status === 'finished' || t.status === 'registration') return []
  return round.pods
    .filter(pod => !pod.result && podReports(t, round, pod, reports).groups.length > 0)
    .map(pod => pod.table)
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

/** Quem lançou esta versão, para o organizador: "lançado por Ana · Bia concordou". */
export function describeReporters(t: Tournament, group: ReportGroup): string {
  const [first, ...others] = group.entryIds.map(id => playerName(t, id))
  if (!others.length) return `lançado por ${first}`
  return `lançado por ${first} · ${joinNames(others)} ${others.length === 1 ? 'concordou' : 'concordaram'}`
}
