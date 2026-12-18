/**
 * Dados da imagem de resultado (classificação final para compartilhar no
 * WhatsApp): o que vai na imagem, sem nada de desenho. O desenho fica em
 * `utils/resultImageCanvas.ts`.
 */
import { formatDateTitle, slugify } from '../utils/format'
import { commanderLabel } from './commanders'
import { isPlayoffs } from './playoffs'
import { finalCutLine, finalistIds, finalStandings, finishGroups } from './standings'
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
  /** OW% formatado ("32,3%"). */
  ow: string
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
  rows: ResultImageRow[]
  /** Linha do "top": quem jogou o top cut ou, sem top cut, quantos premiam (`prizeTop`). */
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

/** Linha do "top" só quando separa alguém: entre 1 e o penúltimo. */
function cutLineFor(top: number, rows: number): number | undefined {
  return top > 0 && top < rows ? top : undefined
}

const pct = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`

/** Endereço sem "https://" nem barra no fim, para caber no rodapé. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '')
}

/** `swiss` é a classificação do suíço (`computeStandings`); a imagem mostra a classificação final. */
export interface ResultImageDataOptions {
  /** Sem top cut: quantos jogadores premiam (linha "Top N" na imagem); 0 = sem linha. Ignorado com top cut. */
  prizeTop?: number
}

export function resultImageData(t: Tournament, swiss: Standing[], url?: string, options: ResultImageDataOptions = {}): ResultImageData {
  const standings = finalStandings(t, swiss)
  const placement = t.settings.scoring.type === 'placement'
  const playoffs = isPlayoffs(t)
  const groups = finishGroups(t)
  // No Playoffs todos jogam as finais: o "corte" é a mesa final.
  const topSize = playoffs ? finalCutLine(t) ?? 0 : groups.size
  const finalIds = new Set(finalistIds(t))
  const swissRounds = t.rounds.filter(r => r.stage === 'swiss').length
  const champion = t.players.find(p => p.id === t.championId)

  const summary = [
    `${t.players.length} ${t.players.length === 1 ? 'jogador' : 'jogadores'}`,
    playoffs ? 'Playoffs' : `${swissRounds} ${swissRounds === 1 ? 'rodada' : 'rodadas'}`,
    topSize && !playoffs ? `top ${topSize}` : '',
  ].filter(Boolean).join(' · ')

  return {
    title: t.settings.name,
    date: formatDateTitle(t.settings.date),
    summary,
    tags: t.settings.tags ?? [],
    champion: champion ? { name: champion.name, commander: champion.commander, commanderText: commanderLabel(champion.commander) } : undefined,
    recordLabel: placement ? '1º-outros' : 'V-E-D',
    rows: standings.map(s => ({
      rank: s.rank,
      name: s.player.name,
      commander: s.player.commander,
      commanderText: commanderLabel(s.player.commander),
      record: placement ? `${s.wins}-${s.losses}` : `${s.wins}-${s.draws}-${s.losses}`,
      points: s.points,
      ow: pct(s.opponentWinRate),
      byes: s.byes,
      dropped: s.dropped,
      champion: s.player.id === t.championId,
      finalist: finalIds.has(s.player.id) && s.player.id !== t.championId,
    })),
    cutLine: cutLineFor(topSize || Math.floor(options.prizeTop ?? 0), standings.length),
    tiebreakers: playoffs
      ? 'Campeão em 1º, depois a final e a consolação · pontos somam todas as mesas'
      : topSize
      ? `Campeão em 1º, depois a final e o top cut · pontos e ${placement ? '1º-outros' : 'V-E-D'} somam o top cut`
      : `Ordem: pontos → OW% → ${placement ? '1º lugares' : 'vitórias'} → sorteio`,
    url: url ? shortUrl(url) : undefined,
  }
}

/** Nome do arquivo da imagem: "liga-cedh-2026-12-04-resultado.png". */
export function resultImageFileName(t: Tournament): string {
  return `${slugify(t.settings.name) || 'torneio'}-${t.settings.date}-resultado.png`
}
