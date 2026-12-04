/**
 * Tags do torneio ("tipo de torneio"): separam estatísticas e filtram
 * torneios, resultados e mesas (ex.: só cEDH, só Bracket 3).
 *
 * São livres, com sugestões. Comparações não diferenciam maiúsculas e
 * acentos, e uma tag digitada igual a uma sugestão vira a sugestão
 * ("cedh" → "cEDH"), para "cEDH" e "cedh" não virarem dois tipos.
 * Ficam em `settings.tags` e vão junto no documento público do torneio
 * (`tournaments.data`), onde o banco as lê para as estatísticas por tipo.
 */

export const TAG_SUGGESTIONS = [
  'cEDH', 'Casual', 'Evento', 'Tribal', '500',
  'Bracket 1', 'Bracket 2', 'Bracket 3', 'Bracket 4', 'Bracket 5',
] as const

export const MAX_TAGS = 8
export const MAX_TAG_LENGTH = 30

/** Chave de comparação: sem diferença de maiúsculas, acentos e espaços repetidos. */
export function tagKey(tag: string): string {
  return tag.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Tag limpa (sem espaços sobrando, no máximo 30 letras); a grafia da sugestão quando é uma delas. */
export function normalizeTag(tag: string): string {
  const clean = tag.trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH).trim()
  return TAG_SUGGESTIONS.find(s => tagKey(s) === tagKey(clean)) ?? clean
}

/** Tags limpas, sem repetidas e sem vazias, até 8. */
export function normalizeTags(tags: readonly string[] | undefined): string[] {
  const out: string[] = []
  for (const raw of tags ?? []) {
    if (typeof raw !== 'string') continue
    const tag = normalizeTag(raw)
    if (tag && !out.some(t => tagKey(t) === tagKey(tag))) out.push(tag)
    if (out.length === MAX_TAGS) break
  }
  return out
}

/** O torneio tem a tag? Sem tag escolhida, todos têm. */
export function hasTag(tags: readonly string[] | null | undefined, tag: string | undefined): boolean {
  if (!tag) return true
  const key = tagKey(tag)
  return (tags ?? []).some(t => tagKey(t) === key)
}

/** Tags usadas num conjunto de torneios, sem repetidas: as sugestões na ordem delas, depois as outras em ordem alfabética. */
export function collectTags(lists: Iterable<readonly string[] | null | undefined>): string[] {
  const byKey = new Map<string, string>()
  for (const list of lists) {
    // Sem o limite de 8 de `normalizeTags`: esse é por torneio, não para o catálogo.
    for (const raw of list ?? []) {
      const tag = typeof raw === 'string' ? normalizeTag(raw) : ''
      if (tag && !byKey.has(tagKey(tag))) byKey.set(tagKey(tag), tag)
    }
  }
  const order = (t: string) => {
    const i = TAG_SUGGESTIONS.findIndex(s => tagKey(s) === tagKey(t))
    return i < 0 ? TAG_SUGGESTIONS.length : i
  }
  return [...byKey.values()].sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'pt-BR'))
}

/** Itens por página do seletor de tipos. */
export const TAG_PAGE_SIZE = 25

export interface TagPickerSource {
  /** Tipos guardados no navegador (todos, já disponíveis). */
  local: readonly string[]
  /** Tipos do banco já carregados, em ordem de chave, só os que batem com a busca. */
  cloud: readonly string[]
  /** Chave do último tipo do banco carregado (nenhum ainda: `undefined`). */
  cloudCursor?: string
  /** O banco não tem mais tipos (ou não há banco). */
  cloudDone: boolean
  search: string
  /** Quantos itens mostrar (páginas carregadas × 25). */
  limit: number
}

/**
 * Lista do seletor de tipos: as sugestões que batem com a busca, depois os
 * demais tipos (navegador + banco) em ordem de chave. Um tipo do navegador só
 * entra depois que o banco carregou até a posição dele: a lista só cresce no
 * fim, sem itens surgindo no meio enquanto se rola.
 */
export function pickTags(src: TagPickerSource): { items: string[]; hasMore: boolean; needsCloud: boolean } {
  const q = tagKey(src.search)
  const matches = (t: string) => !q || tagKey(t).includes(q)
  const presetKeys = new Set(TAG_SUGGESTIONS.map(tagKey))
  const byKey = new Map<string, string>()
  for (const raw of [...src.local, ...src.cloud]) {
    const tag = normalizeTag(raw)
    const key = tagKey(tag)
    if (tag && !presetKeys.has(key) && matches(tag) && !byKey.has(key)) byKey.set(key, tag)
  }
  const rest = [...byKey].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const ready = src.cloudDone ? rest : rest.filter(([key]) => src.cloudCursor !== undefined && key <= src.cloudCursor)
  const all = [...TAG_SUGGESTIONS.filter(matches), ...ready.map(([, tag]) => tag)]
  return {
    items: all.slice(0, src.limit),
    hasMore: all.length > src.limit || !src.cloudDone,
    needsCloud: !src.cloudDone && all.length < src.limit,
  }
}
