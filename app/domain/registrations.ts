/**
 * Inscrições feitas pelos próprios jogadores no site (página pública do
 * evento). O organizador continua dono do torneio, que vive no navegador dele:
 * o app baixa as inscrições online e as aplica aqui ao torneio local.
 *
 * - nome e e-mail vêm sempre do cadastro do jogador no site;
 * - comandante, lista e link do deck vêm da inscrição, e só são reaplicados quando o jogador
 *   muda a inscrição (assim, uma correção do organizador não é desfeita a cada
 *   sincronização);
 * - quem cancelou a inscrição online sai do torneio, se ainda não jogou e as
 *   inscrições ainda estiverem abertas.
 */
import { applyRegistrations as applyOnline, type OnlineRegistrationBase, type RegistrationChanges as Changes } from '@countergamehouse/libs/evento/registrations'
import { isPlayoffs } from './playoffs'
import { addPlayer } from './tournament'
import type { Player, Rng, Tournament } from './types'

/** A regra comum (ligar por e-mail, cancelar, só reaplicar quando muda) vem de `@countergamehouse/libs/evento/registrations`. */
export interface OnlineRegistration extends OnlineRegistrationBase {
  commander?: string
  decklist?: string
  deckUrl?: string
}

export type RegistrationChanges = Changes<Player, OnlineRegistration>

const hasPlayed = (t: Tournament, id: string) => t.rounds.some(r => r.pods.some(p => p.playerIds.includes(id)))

export function applyRegistrations(t: Tournament, regs: OnlineRegistration[], rng: Rng = Math.random): RegistrationChanges {
  const { changes, entrants } = applyOnline<Player, OnlineRegistration>({
    entrants: t.players,
    // No top cut ou encerrado, ninguém novo entra. No Playoffs, os 8 são inscritos pelo
    // organizador: a inscrição online só liga a conta (pelo e-mail) e traz a lista do jogador.
    acceptsNew: !isPlayoffs(t) && (t.status === 'registration' || t.status === 'swiss'),
    open: t.status === 'registration',
    hasPlayed: id => hasPlayed(t, id),
    add: reg => addPlayer(t, {
      name: reg.name,
      email: reg.email,
      commander: reg.commander,
      decklist: reg.decklist,
      deckUrl: reg.deckUrl,
      source: 'online',
      playerId: reg.playerId,
      registrationUpdatedAt: reg.updatedAt,
    }, rng) ?? undefined,
    fieldsOf: reg => ({
      commander: reg.commander?.trim() || undefined,
      decklist: reg.decklist?.trim() || undefined,
      deckUrl: reg.deckUrl?.trim() || undefined,
    }),
  }, regs)
  if (entrants !== t.players) t.players = entrants
  return changes
}
