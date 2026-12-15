/**
 * Monta um torneio a partir de um cenário escrito por nomes (mesas já
 * jogadas + resultados) e gera o pareamento da próxima rodada com as
 * mesmas regras do app.
 */
import { seededRng } from '@countergamehouse/libs/evento/random'
import { computeStandings } from '../../app/domain/standings'
import { addPlayer, advance, createTournament, reportResult } from '../../app/domain/tournament'
import type { PodResult, Round, Standing, Tournament, TournamentSettings } from '../../app/domain/types'

/**
 * Resultado de uma mesa:
 * - `'Nome'`                  → esse jogador venceu;
 * - `'empate'`                → todos da mesa empataram;
 * - `{ empate: ['A', 'B'] }`  → só esses empataram (os demais perderam);
 * - `{ colocacao: [...] }`    → ordem de colocação (torneios por colocação).
 */
export type TableResult = string | { empate: string[] } | { colocacao: string[] }

export interface ScenarioRound {
  /** Cada mesa em ordem de assento (1º a jogar primeiro). */
  mesas: string[][]
  resultados: TableResult[]
}

export interface Scenario {
  /** Lista de inscritos; se omitida, são os nomes que aparecem nas mesas. */
  participantes?: string[]
  rodadas: ScenarioRound[]
  /** Regras do torneio; omitido = configurações padrão do app. */
  regras?: Partial<TournamentSettings>
  /** Semente do sorteio (desempates de assento e ordem de busca). */
  semente?: number
}

export interface NextPairing {
  tournament: Tournament
  round: Round
  /** Mesas da próxima rodada, por nome, em ordem de assento. */
  mesas: string[][]
  byes: string[]
  classificacao: Standing[]
}

/** Compara nomes ignorando acentos, maiúsculas e espaços extras ("Vinicius" = "Vinícius "). */
export function normalizeName(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Aceita a lista colada com numeração ("1 Murilo", "12 lucasfsanti"). */
export function parseParticipants(text: string): string[] {
  return text.split('\n').map(l => l.replace(/^\s*\d+[.)-]?\s+/, '').trim()).filter(Boolean)
}

export function pairNextRound(scenario: Scenario): NextPairing {
  const rng = seededRng(scenario.semente ?? 1)
  const t = createTournament(scenario.regras)
  const participantes = scenario.participantes
    ?? [...new Map(scenario.rodadas.flatMap(r => r.mesas.flat()).map(n => [normalizeName(n), n.trim()])).values()]
  for (const name of participantes) {
    if (!addPlayer(t, { name: name.trim() }, rng)) throw new Error(`Participante repetido: ${name}`)
  }

  const idByName = new Map(t.players.map(p => [normalizeName(p.name), p.id]))
  const nameById = new Map(t.players.map(p => [p.id, p.name]))
  const id = (name: string) => {
    const found = idByName.get(normalizeName(name))
    if (!found) throw new Error(`“${name}” não está na lista de participantes.`)
    return found
  }

  scenario.rodadas.forEach((rodada, index) => {
    const number = index + 1
    if (rodada.mesas.length !== rodada.resultados.length) {
      throw new Error(`Rodada ${number}: ${rodada.mesas.length} mesas e ${rodada.resultados.length} resultados.`)
    }
    const seen = new Set<string>()
    const pods = rodada.mesas.map((mesa, i) => {
      const playerIds = mesa.map(id)
      for (const p of playerIds) {
        if (seen.has(p)) throw new Error(`Rodada ${number}: ${nameById.get(p)} aparece em mais de uma mesa.`)
        seen.add(p)
      }
      return { table: i + 1, playerIds }
    })
    t.rounds.push({ number, stage: 'swiss', label: `Rodada ${number}`, pods })
    t.status = 'swiss'

    rodada.resultados.forEach((r, i) => {
      const pod = pods[i]!
      let result: PodResult
      if (typeof r === 'string') {
        result = normalizeName(r) === 'empate'
          ? { kind: 'draw', drawIds: [...pod.playerIds] }
          : { kind: 'win', winnerId: id(r) }
      }
      else if ('empate' in r) result = { kind: 'draw', drawIds: r.empate.map(id) }
      else result = { kind: 'ranking', order: r.colocacao.map(id) }
      reportResult(t, number, pod.table, result) // valida jogador fora da mesa etc.
    })
  })

  const round = advance(t, rng)
  if (!round) throw new Error('O torneio terminou; não há próxima rodada suíça.')
  const names = (ids: string[]) => ids.map(p => nameById.get(p)!)
  return {
    tournament: t,
    round,
    mesas: round.pods.filter(p => !p.bye).map(p => names(p.playerIds)),
    byes: round.pods.filter(p => p.bye).flatMap(p => names(p.playerIds)),
    classificacao: computeStandings(t),
  }
}

/** Texto legível do pareamento, com os pontos de cada jogador. */
export function formatPairing(result: NextPairing): string {
  const pts = new Map(result.classificacao.map(s => [s.player.name, s.points]))
  const lines = result.mesas.map((mesa, i) =>
    `Mesa ${i + 1}: ${mesa.map((n, seat) => `${seat + 1}º ${n} (${pts.get(n)})`).join(' | ')}`,
  )
  if (result.byes.length) lines.push(`Byes: ${result.byes.join(', ')}`)
  return lines.join('\n')
}
