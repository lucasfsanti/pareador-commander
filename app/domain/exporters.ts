import { finalStandings } from './standings'
import type { Player, Tournament } from './types'

export type EventLinkIdentifier = 'email-first' | 'name'

/**
 * Lista de convidados para o EventLink.
 *
 * Ao criar um evento, o EventLink aceita um .CSV com o e-mail da Wizards
 * Account **ou** um nome de exibição na primeira coluna (é a única coluna
 * lida). E-mails que não pertencem a uma Wizards Account e linhas
 * duplicadas são recusados. Por isso o arquivo sai sem cabeçalho, uma
 * pessoa por linha.
 */
export function eventLinkInviteCsv(players: Player[], identifier: EventLinkIdentifier = 'email-first'): string {
  const seen = new Set<string>()
  const lines: string[] = []
  for (const p of players) {
    const value = (identifier === 'email-first' && p.email?.trim()) || p.name.trim()
    const key = value.toLowerCase()
    if (!value || seen.has(key)) continue
    seen.add(key)
    lines.push(/[",\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)
  }
  return lines.join('\r\n') + '\r\n'
}

/** Todas as listas em um único texto (para conferência ou impressão), com o link do deck de quem mandou. */
export function decklistsText(players: Player[]): string {
  return players
    .filter(p => p.decklist || p.deckUrl)
    .map(p => [
      `==== ${p.name}${p.commander ? ` — ${p.commander}` : ''} ====`,
      ...(p.deckUrl ? [`Link: ${p.deckUrl}`] : []),
      ...(p.decklist ? [p.decklist] : []),
    ].join('\n'))
    .join('\n\n') + '\n'
}

/**
 * Origens que a liga (liga.boltshorts.com, "Lançar resultados") aceita no
 * pacote importado. A liga recusa qualquer outra: por isso o pareador se
 * apresenta como EMP, que tem a mesma lógica de mesa multiplayer (um vencedor
 * por mesa, empate entre os marcados, os demais perdem).
 */
export type LigaSource = 'emp' | 'eventlink'

export interface LigaPlayer {
  name: string
  /** Vitórias (1º lugar na mesa; bye conta como vitória, como no EventLink). */
  w: number
  /** Empates. */
  d: number
  /** Derrotas. */
  l: number
  pts: number
  rank: number
}

/**
 * Pacote comum da extensão "Counter Liga" (extract.js): o mesmo JSON do botão
 * "Copiar para colar na liga", aceito em "Lançar resultados → Colar resultados".
 */
export interface LigaImport {
  source: LigaSource
  event: {
    id: string | null
    title: string
    /** aaaa-mm-dd */
    date: string | null
    round: number | null
    rounds: number | null
    finished: boolean
  }
  players: LigaPlayer[]
}

/**
 * Resultado de um torneio encerrado no formato da extensão "Counter Liga".
 *
 * Usa a classificação final (`finalStandings`): posição, pontos e V/E/D somam o
 * top cut. Na pontuação por colocação, 1º lugar conta como vitória e o resto
 * como derrota. Bye conta como vitória. Quem se inscreveu e não jogou sai com
 * 0/0/0 (a liga já o marca como "sem partidas"). O id do evento é o id do
 * torneio, para a liga avisar se ele já foi lançado.
 */
export function ligaImportPayload(t: Tournament, source: LigaSource = 'emp'): LigaImport {
  if (t.status !== 'finished') throw new Error('O torneio ainda não foi encerrado.')
  const rounds = t.rounds.length || null
  return {
    source,
    event: {
      id: t.id,
      title: t.settings.name.replace(/\s+/g, ' ').trim().slice(0, 160),
      date: /^\d{4}-\d{2}-\d{2}$/.test(t.settings.date) ? t.settings.date : null,
      round: rounds,
      rounds,
      finished: true,
    },
    players: finalStandings(t).map(s => ({
      name: s.player.name.replace(/\s+/g, ' ').trim(),
      w: s.wins + s.byes,
      d: s.draws,
      l: s.losses,
      pts: Math.round(s.points),
      rank: s.rank,
    })),
  }
}

/** O texto para colar na liga: o JSON do pacote, como o botão "Copiar" da extensão. */
export function ligaImportJson(t: Tournament, source?: LigaSource): string {
  return JSON.stringify(ligaImportPayload(t, source))
}
