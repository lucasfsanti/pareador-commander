import { outcomeFor } from '~/domain/standings'
import { activePlayers, currentRound, playerName } from '~/domain/tournament'
import type { Tournament } from '~/domain/types'

/** Avisos da faixa amarela (página do torneio e telão). */
export function tickerItems(t: Tournament): string[] {
  const items: string[] = []
  const round = currentRound(t)
  const s = t.settings
  if (round) {
    items.push(round.stage === 'swiss' ? `${round.label} de ${s.swissRounds}` : round.label)
    for (const pod of round.pods) {
      if (pod.bye || !pod.result) continue
      const winner = pod.playerIds.find(id => outcomeFor(pod.result!, id) === 'win')
      items.push(winner ? `Mesa ${pod.table} · ${playerName(t, winner)} venceu` : `Mesa ${pod.table} · empate`)
    }
    const playable = round.pods.filter(p => !p.bye)
    items.push(`${playable.filter(p => p.result).length}/${playable.length} mesas com resultado`)
  }
  else {
    items.push('Inscrições abertas')
  }
  items.push(`${activePlayers(t).length} jogadores`)
  if (s.extraTurns) items.push(`Ao fim do tempo: mais ${s.extraTurns} ${s.extraTurns === 1 ? 'turno' : 'turnos'}`)
  if (s.topCut && t.status !== 'top' && t.status !== 'finished') items.push(`Top ${s.topCut} no fim do suíço`)
  items.push(s.scoring.type === 'wdl'
    ? `Pontuação ${s.scoring.win}/${s.scoring.draw}/${s.scoring.loss}`
    : `Pontuação por colocação ${s.scoring.placement.slice(0, 4).join('/')}`)
  return items
}
