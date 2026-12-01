import type { Player } from './types'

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

/** Todas as listas em um único texto (para conferência ou impressão). */
export function decklistsText(players: Player[]): string {
  return players
    .filter(p => p.decklist)
    .map(p => `==== ${p.name}${p.commander ? ` — ${p.commander}` : ''} ====\n${p.decklist}`)
    .join('\n\n') + '\n'
}
