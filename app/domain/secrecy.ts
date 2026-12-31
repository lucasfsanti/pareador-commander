/**
 * O que fica secreto antes do sorteio da 1ª rodada (pedido do Lucas em 2026-12-30).
 *
 * Enquanto o torneio está nas inscrições, ninguém vê o comandante dos outros:
 * nem o público, nem os outros jogadores, nem o organizador. Cada um vê só o
 * próprio. Como a lista revela o comandante, nesse período o organizador também
 * não abre as listas dos outros (elas continuam secretas para o público até o
 * fim do torneio, e no Playoffs também para o organizador até o fim).
 *
 * O dado continua no navegador do organizador (ele precisa dele para publicar
 * os comandantes no sorteio); o que muda é que nenhuma tela o mostra. No banco,
 * a regra está na migração `20261221000000_comandantes_secretos.sql`.
 */
import { listsHiddenFromOrganizer } from './playoffs'
import type { Player, Tournament } from './types'

/** Comandantes ficam públicos (para todos, organizador incluído) depois que a 1ª rodada é sorteada. */
export function commandersArePublic(t: Pick<Tournament, 'status'>): boolean {
  return t.status !== 'registration'
}

/** Inscrição do próprio usuário (ligada à conta dele no site): ele sempre vê o próprio comandante e a própria lista. */
export function isOwnEntry(p: Pick<Player, 'playerId'>, myPlayerId: string | null | undefined): boolean {
  return !!myPlayerId && p.playerId === myPlayerId
}

/** O comandante deste jogador pode aparecer para quem está vendo a tela? */
export function showsCommander(t: Pick<Tournament, 'status'>, p: Pick<Player, 'playerId'>, myPlayerId: string | null | undefined): boolean {
  return commandersArePublic(t) || isOwnEntry(p, myPlayerId)
}

/** O jogador como pode aparecer na tela: sem o comandante enquanto ele é secreto. */
export function withVisibleCommander<P extends Pick<Player, 'playerId' | 'commander'>>(t: Pick<Tournament, 'status'>, p: P, myPlayerId: string | null | undefined): P {
  return showsCommander(t, p, myPlayerId) ? p : { ...p, commander: undefined }
}

/**
 * O organizador pode abrir a lista e o link deste jogador? Não no Playoffs
 * antes do fim, nem antes do sorteio da 1ª rodada (a lista revela o comandante),
 * a não ser a própria.
 */
export function organizerSeesDeck(t: Pick<Tournament, 'settings' | 'status'>, p: Pick<Player, 'playerId'>, myPlayerId: string | null | undefined): boolean {
  if (listsHiddenFromOrganizer(t)) return false
  return showsCommander(t, p, myPlayerId)
}
