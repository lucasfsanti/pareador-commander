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
import { addPlayer } from './tournament'
import type { Player, Rng, Tournament } from './types'

export interface OnlineRegistration {
  /** Id do jogador no cadastro do site. */
  playerId: string
  name: string
  email?: string
  commander?: string
  decklist?: string
  deckUrl?: string
  updatedAt: string
}

export interface RegistrationChanges {
  added: Player[]
  updated: Player[]
  removed: Player[]
  /** Inscrições que não puderam entrar (torneio já no top cut/encerrado, ou conflito com outro inscrito). */
  skipped: OnlineRegistration[]
}

const norm = (v?: string) => v?.trim().toLowerCase() || undefined
const hasPlayed = (t: Tournament, id: string) => t.rounds.some(r => r.pods.some(p => p.playerIds.includes(id)))

export function applyRegistrations(t: Tournament, regs: OnlineRegistration[], rng: Rng = Math.random): RegistrationChanges {
  const changes: RegistrationChanges = { added: [], updated: [], removed: [], skipped: [] }

  for (const reg of regs) {
    const email = norm(reg.email)
    // Já ligado à conta, ou inscrito antes pelo organizador com o mesmo e-mail.
    const existing = t.players.find(p => p.playerId === reg.playerId)
      ?? (email ? t.players.find(p => !p.playerId && norm(p.email) === email) : undefined)

    if (existing) {
      let changed = false
      const set = <K extends keyof Player>(key: K, value: Player[K]) => {
        if (existing[key] === value) return
        // `undefined` some do JSON salvo (mesmo efeito de apagar o campo).
        existing[key] = value
        changed = true
      }
      set('playerId', reg.playerId)
      set('name', reg.name.trim())
      set('email', reg.email?.trim() || undefined)
      if (existing.registrationUpdatedAt !== reg.updatedAt) {
        set('commander', reg.commander?.trim() || undefined)
        set('decklist', reg.decklist?.trim() || undefined)
        set('deckUrl', reg.deckUrl?.trim() || undefined)
        set('registrationUpdatedAt', reg.updatedAt)
      }
      if (changed) changes.updated.push(existing)
      continue
    }

    if (t.status === 'top' || t.status === 'finished') {
      changes.skipped.push(reg)
      continue
    }
    const added = addPlayer(t, {
      name: reg.name,
      email: reg.email,
      commander: reg.commander,
      decklist: reg.decklist,
      deckUrl: reg.deckUrl,
      source: 'online',
      playerId: reg.playerId,
      registrationUpdatedAt: reg.updatedAt,
    }, rng)
    if (added) changes.added.push(added)
    else changes.skipped.push(reg)
  }

  if (t.status === 'registration') {
    const online = new Set(regs.map(r => r.playerId))
    const gone = t.players.filter(p => p.source === 'online' && p.playerId && !online.has(p.playerId) && !hasPlayed(t, p.id))
    t.players = t.players.filter(p => !gone.includes(p))
    changes.removed.push(...gone)
  }

  return changes
}
