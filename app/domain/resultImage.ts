/**
 * Dados da imagem de resultado (classificação final para compartilhar no
 * WhatsApp): o que vai na imagem, sem nada de desenho. O desenho fica em
 * `utils/resultImageCanvas.ts`.
 */
import { formatDateTitle, slugify } from '../utils/format'
import { commanderLabel } from './commanders'
import { finalStandings } from './standings'
import type { Standing, Tournament } from './types'

export interface ResultImageRow {
  /** Posição final. */
  rank: number
  name: string
  /** Comandante(s) como gravado ("A + B"): de onde vêm as artes. */
  commander?: string
  /** Texto curto do comandante (partners só até a vírgula). */
  commanderText: string
  /** "V-E-D" (ou "1º-outros" na pontuação por colocação), somando o top cut. */
  record: string
  /** Pontos, somando o top cut. */
  points: number
  /** Valores dos desempates, na ordem de `tiebreakLabels`: OW%, vitórias (1º lugares), sorteio. */
  tiebreaks: string[]
  byes: number
  dropped: boolean
  champion: boolean
  /** Jogou a final (e não foi campeão). */
  finalist: boolean
}

export interface ResultImageData {
  title: string
  /** "04 dezembro 26" (o título vazado do cabeçalho). */
  date: string
  /** "13 jogadores · 4 rodadas · top 10". */
  summary: string
  tags: string[]
  champion?: { name: string; commander?: string; commanderText: string }
  /** Cabeçalho da coluna do retrospecto. */
  recordLabel: string
  /** Nome de cada critério de desempate, na ordem em que vale (desempate 1, 2, 3). */
  tiebreakLabels: string[]
  rows: ResultImageRow[]
  /** Linha do top cut: depois de quantas posições (quem jogou o top cut vem antes). */
  cutLine?: number
  /** Explicação da ordem da tabela, no rodapé. */
  tiebreakers: string
  /** Endereço da página pública, quando o torneio está online. */
  url?: string
}

/** Até quantas linhas a imagem fica numa coluna só; acima disso, duas colunas (para não virar uma tira estreita no WhatsApp). */
export const SINGLE_COLUMN_MAX = 20

export function imageColumns(rows: number): 1 | 2 {
  return rows > SINGLE_COLUMN_MAX ? 2 : 1
}

/** Divide as linhas em colunas, a primeira com a metade arredondada para cima. */
export function splitIntoColumns<T>(rows: T[], columns: 1 | 2): T[][] {
  if (columns === 1) return [rows]
  const half = Math.ceil(rows.length / 2)
  return [rows.slice(0, half), rows.slice(half)]
}

const pct = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`

/** Endereço sem "https://" nem barra no fim, para caber no rodapé. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '')
}

/** `swiss` é a classificação do suíço (`computeStandings`); a imagem mostra a classificação final. */
export function resultImageData(t: Tournament, swiss: Standing[], url?: string): ResultImageData {
  const standings = finalStandings(t, swiss)
  const placement = t.settings.scoring.type === 'placement'
  const topRounds = t.rounds.filter(r => r.stage === 'top')
  const topIds = new Set(topRounds.flatMap(r => [...r.pods.flatMap(p => p.playerIds), ...(r.advancedIds ?? [])]))
  const final = topRounds.find(r => r.label === 'Final')
  const finalIds = new Set(final?.pods.flatMap(p => p.playerIds) ?? [])
  const swissRounds = t.rounds.filter(r => r.stage === 'swiss').length
  const champion = t.players.find(p => p.id === t.championId)

  const summary = [
    `${t.players.length} ${t.players.length === 1 ? 'jogador' : 'jogadores'}`,
    `${swissRounds} ${swissRounds === 1 ? 'rodada' : 'rodadas'}`,
    topIds.size ? `top ${topIds.size}` : '',
  ].filter(Boolean).join(' · ')

  return {
    title: t.settings.name,
    date: formatDateTitle(t.settings.date),
    summary,
    tags: t.settings.tags ?? [],
    champion: champion ? { name: champion.name, commander: champion.commander, commanderText: commanderLabel(champion.commander) } : undefined,
    recordLabel: placement ? '1º-outros' : 'V-E-D',
    tiebreakLabels: ['OW%', placement ? '1º lugares' : 'Vitórias', 'Sorteio'],
    rows: standings.map(s => ({
      rank: s.rank,
      name: s.player.name,
      commander: s.player.commander,
      commanderText: commanderLabel(s.player.commander),
      record: placement ? `${s.wins}-${s.losses}` : `${s.wins}-${s.draws}-${s.losses}`,
      points: s.points,
      tiebreaks: [pct(s.opponentWinRate), String(s.wins), s.drawRank ? `${s.drawRank}º` : '—'],
      byes: s.byes,
      dropped: s.dropped,
      champion: s.player.id === t.championId,
      finalist: finalIds.has(s.player.id) && s.player.id !== t.championId,
    })),
    cutLine: topIds.size && topIds.size < standings.length ? topIds.size : undefined,
    tiebreakers: topIds.size
      ? `Campeão em 1º, depois a final e o top cut · pontos e ${placement ? '1º-outros' : 'V-E-D'} somam o top cut`
      : 'Ordem: pontos → desempates 1, 2 e 3',
    url: url ? shortUrl(url) : undefined,
  }
}

/** Nome do arquivo da imagem: "liga-cedh-2026-12-04-resultado.png". */
export function resultImageFileName(t: Tournament): string {
  return `${slugify(t.settings.name) || 'torneio'}-${t.settings.date}-resultado.png`
}
