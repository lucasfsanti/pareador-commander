import { outcomeFor } from '../domain/standings'
import { isPlayoffs } from '../domain/playoffs'
import { activePlayers, currentRound, playerName, podTitle, roundProgress } from '../domain/tournament'
import type { Tournament } from '../domain/types'

/** Avisos da faixa amarela (página do torneio e telão). */
export function tickerItems(t: Tournament): string[] {
  const items: string[] = []
  const round = currentRound(t)
  const s = t.settings
  const champion = t.status === 'finished' && t.championId ? playerName(t, t.championId) : ''
  if (champion) {
    items.push(`Campeão · ${champion}`, 'Torneio encerrado')
  }
  else if (round) {
    items.push(roundProgress(t, round))
    for (const pod of round.pods) {
      if (pod.bye || !pod.result) continue
      const winner = pod.playerIds.find(id => outcomeFor(pod.result!, id) === 'win')
      items.push(winner ? `${podTitle(pod)} · ${playerName(t, winner)} venceu` : `${podTitle(pod)} · empate`)
    }
    const playable = round.pods.filter(p => !p.bye)
    items.push(`${playable.filter(p => p.result).length}/${playable.length} mesas com resultado`)
  }
  else {
    items.push('Inscrições abertas')
  }
  items.push(`${activePlayers(t).length} jogadores`)
  if (isPlayoffs(t)) {
    if (t.status !== 'finished') items.push('Playoffs · vencedores de cada mesa vão à final')
  }
  else if (s.topCut && t.status !== 'top' && t.status !== 'finished') items.push(`Top ${s.topCut} no fim do suíço`)
  items.push(s.scoring.type === 'wdl'
    ? `Pontuação ${s.scoring.win}/${s.scoring.draw}/${s.scoring.loss}`
    : `Pontuação por colocação ${s.scoring.placement.slice(0, 4).join('/')}`)
  return items
}
