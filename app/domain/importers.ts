import type { NewPlayer } from './tournament'

const EMAIL = /[^\s<>"',;]+@[^\s<>"',;]+\.[^\s<>"',;]+/

function splitCsvLine(line: string, sep: string): string[] {
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    }
    else if (ch === '"') quoted = true
    else if (ch === sep) { cells.push(cell.trim()); cell = '' }
    else cell += ch
  }
  cells.push(cell.trim())
  return cells
}

function detectSeparator(lines: string[]): string | null {
  for (const sep of ['\t', ';', ',']) {
    if (lines.some(l => l.includes(sep))) return sep
  }
  return null
}

const HEADER_ALIASES: Record<keyof Pick<NewPlayer, 'name' | 'email' | 'commander'> | 'firstName' | 'lastName', string[]> = {
  name: ['nome', 'name', 'jogador', 'player', 'display name', 'displayname', 'nome completo'],
  firstName: ['first name', 'firstname', 'primeiro nome'],
  lastName: ['last name', 'lastname', 'sobrenome'],
  email: ['email', 'e-mail', 'email address', 'emailaddress', 'wizards account email', 'wizards email'],
  commander: ['comandante', 'commander', 'deck', 'general'],
}

function headerIndex(header: string[], key: keyof typeof HEADER_ALIASES): number {
  return header.findIndex(h => HEADER_ALIASES[key].includes(h.toLowerCase().trim()))
}

/**
 * Lê uma lista de jogadores colada ou exportada em CSV.
 * Aceita:
 * - CSV/TSV com cabeçalho (nome, email, comandante — também em inglês,
 *   inclusive "First Name"/"Last Name", como no export do Spicerack/Melee);
 * - CSV sem cabeçalho: 1ª coluna nome, e-mail detectado em qualquer coluna;
 * - uma pessoa por linha: "Nome Sobrenome", "Nome <email>" ou só "email".
 */
export function parsePlayerList(text: string): NewPlayer[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  if (lines.length === 0) return []
  const sep = detectSeparator(lines)
  const rows = lines.map(l => (sep ? splitCsvLine(l, sep) : [l]))

  const header = rows[0]!
  const idx = {
    name: headerIndex(header, 'name'),
    firstName: headerIndex(header, 'firstName'),
    lastName: headerIndex(header, 'lastName'),
    email: headerIndex(header, 'email'),
    commander: headerIndex(header, 'commander'),
  }
  const hasHeader = Object.values(idx).some(i => i >= 0)
  const body = hasHeader ? rows.slice(1) : rows

  const players: NewPlayer[] = []
  for (const row of body) {
    let name = ''
    let email: string | undefined
    let commander: string | undefined

    if (hasHeader) {
      name = idx.name >= 0 ? row[idx.name] ?? '' : ''
      if (!name && (idx.firstName >= 0 || idx.lastName >= 0)) {
        name = [row[idx.firstName] ?? '', row[idx.lastName] ?? ''].join(' ').trim()
      }
      email = idx.email >= 0 ? row[idx.email] : row.find(c => EMAIL.test(c))
      commander = idx.commander >= 0 ? row[idx.commander] : undefined
    }
    else {
      const emailCell = row.find(c => EMAIL.test(c))
      email = emailCell?.match(EMAIL)?.[0]
      const nameCell = row.find(c => c && c !== emailCell) ?? emailCell ?? ''
      name = nameCell.replace(EMAIL, '').replace(/[<>()]/g, '').trim()
      commander = row.length > 2 ? row.filter(c => c !== emailCell && c !== nameCell)[0] : undefined
    }

    email = email?.match(EMAIL)?.[0]
    if (!name && email) name = email.split('@')[0]!
    if (!name) continue
    players.push({ name, email, commander: commander || undefined, source: 'csv' })
  }
  return players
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
