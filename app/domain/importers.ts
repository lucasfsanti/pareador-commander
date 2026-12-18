import { parsePlayerList as parseList } from '@countergamehouse/libs/evento/playerList'
import type { NewPlayer } from './tournament'

/**
 * Lê uma lista de jogadores colada ou exportada em CSV. A leitura (cabeçalho em
 * português ou inglês, "First Name"/"Last Name", sem cabeçalho, uma pessoa por
 * linha) vem de `@countergamehouse/libs/evento/playerList`; aqui entra a coluna
 * do comandante.
 */
export function parsePlayerList(text: string): NewPlayer[] {
  return parseList(text, { commander: ['comandante', 'commander', 'deck', 'general'] })
    .map(p => ({ name: p.name, email: p.email, commander: p.extra.commander, source: 'csv' as const }))
}

/** Formato gerado pelo script de exportação do EventLink (ver docs/EVENTLINK.md). */
export interface EventLinkExport {
  source: 'eventlink'
  eventId: string
  title?: string
  emailsAvailable?: boolean
  players: EventLinkPlayer[]
}

export interface EventLinkPlayer {
  personaId?: string
  displayName?: string | null
  firstName?: string | null
  lastName?: string | null
  emailAddress?: string | null
  status?: string | null
}

export function parseEventLinkExport(text: string): { eventId?: string; title?: string; emailsAvailable: boolean; players: NewPlayer[] } {
  let data: unknown
  try {
    data = JSON.parse(text.trim())
  }
  catch {
    throw new Error('O conteúdo colado não é um JSON válido. Copie novamente o resultado do script do EventLink.')
  }

  // Aceita tanto o formato do nosso script quanto a resposta crua do GraphQL.
  const obj = data as Partial<EventLinkExport> & { data?: { event?: { id?: string; title?: string; registeredPlayers?: EventLinkPlayer[] } } }
  const event = obj.data?.event
  const raw: EventLinkPlayer[] | undefined = obj.players ?? event?.registeredPlayers
  if (!Array.isArray(raw)) throw new Error('JSON sem lista de jogadores (esperado "players" ou "data.event.registeredPlayers").')

  const players: NewPlayer[] = raw
    .filter(p => !p.status || !/cancel|removed|dropped/i.test(p.status))
    .map((p) => {
      const full = [p.firstName, p.lastName].filter(Boolean).join(' ').trim()
      return {
        name: full || p.displayName || p.emailAddress || 'Jogador sem nome',
        email: p.emailAddress || undefined,
        externalId: p.personaId ? `eventlink:${p.personaId}` : undefined,
        source: 'eventlink' as const,
      }
    })

  return {
    eventId: obj.eventId ?? event?.id,
    title: obj.title ?? event?.title,
    emailsAvailable: obj.emailsAvailable ?? players.some(p => p.email),
    players,
  }
}
