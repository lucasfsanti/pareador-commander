/**
 * Busca de jogadores cadastrados no site (nome ou e-mail), para o organizador
 * escolher quem inscrever (ex.: os 8 do Playoffs). As consultas ficam no
 * componente `PlayerPicker`; aqui, só a parte pura: o filtro e a junção dos
 * resultados das duas buscas (por nome e por e-mail).
 */

export interface RegisteredPlayer {
  /** Id do jogador no cadastro do site (`players.id`). */
  playerId: string
  name: string
  email?: string
}

/** Termo para `ilike` com os curingas do usuário escapados: "ana_1" → "%ana\\_1%". */
export function ilikeTerm(search: string): string {
  return `%${search.trim().replace(/[\\%_]/g, c => `\\${c}`)}%`
}

type Contacts = { email: string | null } | { email: string | null }[] | null | undefined

/** O e-mail de `player_contacts`, que o PostgREST devolve como objeto ou lista. */
export function contactEmail(contacts: Contacts): string | undefined {
  return (Array.isArray(contacts) ? contacts[0] : contacts)?.email ?? undefined
}

/**
 * Junta os resultados (sem repetir jogador), na ordem: quem começa com o termo
 * no nome ou no e-mail, depois o resto, cada grupo em ordem alfabética. Tira os
 * já escolhidos em outras linhas.
 */
export function mergePlayerResults(search: string, lists: RegisteredPlayer[][], exclude: string[] = [], limit = 12): RegisteredPlayer[] {
  const q = search.trim().toLowerCase()
  const byId = new Map<string, RegisteredPlayer>()
  for (const p of lists.flat()) {
    if (exclude.includes(p.playerId)) continue
    const prev = byId.get(p.playerId)
    byId.set(p.playerId, { ...prev, ...p, email: p.email ?? prev?.email })
  }
  const starts = (p: RegisteredPlayer) => p.name.toLowerCase().startsWith(q) || !!p.email?.toLowerCase().startsWith(q)
  return [...byId.values()]
    .sort((a, b) => Number(starts(b)) - Number(starts(a)) || a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, limit)
}
