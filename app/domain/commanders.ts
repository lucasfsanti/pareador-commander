/**
 * Regras puras (sem Vue) para mostrar a arte dos comandantes atrás do nome
 * do jogador: separar parceiros e montar o degradê das cores. O foco e a
 * posição da arte vêm de @countergamehouse/libs/arte/focus (reexportados aqui).
 */

export { DEFAULT_FOCUS, FACE_MIN_SCORE, focusFromFaces, layoutArts, placeArt } from '@countergamehouse/libs/arte/focus'
export type { ArtFocus, ArtInput, ArtPlacement, FaceBox, FocusSource } from '@countergamehouse/libs/arte/focus'

/** Separa "Tymna the Weaver + Thrasios, Triton Hero" (também "/" ou "&") em nomes de carta. */
export function splitCommanders(commander: string | undefined): string[] {
  if (!commander?.trim()) return []
  return commander
    .split(/\s+(?:\+|&|\/)\s+/)
    .map(name => name.trim())
    .filter(Boolean)
    .slice(0, 2)
}

/**
 * Texto curto do(s) comandante(s): com partner/background mostra só o nome antes
 * da vírgula ("Rograkh + Silas Renn"), para sobrar espaço para as artes.
 */
export function commanderLabel(commander: string | undefined): string {
  const names = splitCommanders(commander)
  if (names.length < 2) return names[0] ?? ''
  return names.map(n => n.split(',')[0]!.trim()).join(' + ')
}

/** Chave de cache para o nome de uma carta (sem diferenciar maiúsculas/acentos). */
export function cardKey(name: string): string {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Cores das Ligas da Counter (identidade de cor), na ordem WUBRG. */
export const MANA_HEX: Record<string, string> = {
  W: '#e7d98f',
  U: '#2f6fb0',
  B: '#473f54',
  R: '#b42318',
  G: '#3f8a52',
  C: '#9a9286',
}

/** Une as identidades de cor (ex.: "WB" + "GU" → "WUBG"), na ordem WUBRG. */
export function mergeIdentity(identities: string[]): string {
  const all = new Set(identities.join('').toUpperCase().split(''))
  return 'WUBRG'.split('').filter(c => all.has(c)).join('')
}

/**
 * Degradê da borda no estilo da moldura de cartas multicoloridas: cada cor tem
 * um trecho sólido e se funde com a próxima. Identidade vazia = incolor.
 */
export function identityGradient(identity: string): string {
  const stops = identityStops(identity)
  if (stops.length === 1) return `linear-gradient(90deg, ${stops[0]!.color}, ${stops[0]!.color})`
  return `linear-gradient(90deg, ${stops.map(s => `${s.color} ${(s.offset * 100).toFixed(1)}%`).join(', ')})`
}

/** Paradas do degradê de `identityGradient` (offset de 0 a 1), também usadas no canvas da imagem de resultado. */
export function identityStops(identity: string): { offset: number; color: string }[] {
  const cols = identity ? identity.split('') : ['C']
  const hex = cols.map(c => MANA_HEX[c] ?? MANA_HEX.C!)
  if (hex.length === 1) return [{ offset: 0, color: hex[0]! }]
  const seg = 1 / hex.length
  return hex.flatMap((color, i) => [
    { offset: Number((i * seg + seg * 0.3).toFixed(3)), color },
    { offset: Number((i * seg + seg * 0.7).toFixed(3)), color },
  ])
}

/** Carta de comandante como o Scryfall a descreve (o suficiente para ordenar e validar). */
export interface CommanderCard {
  /** Nome oficial completo (cartas de duas faces: "Frente // Verso"). */
  name: string
  type_line: string
}

const isBackground = (card: CommanderCard) => /\bBackground\b/.test(card.type_line)

/**
 * Ordem fixa para gravar a dupla de comandantes: Background por último e o
 * resto em ordem alfabética — assim "Tymna + Thrasios" e "Thrasios + Tymna"
 * contam como o mesmo par nas estatísticas.
 */
export function orderCommanders(cards: CommanderCard[]): string[] {
  return [...cards]
    .sort((a, b) => Number(isBackground(a)) - Number(isBackground(b)) || a.name.localeCompare(b.name, 'en'))
    .map(c => c.name)
}

/** Junta os comandantes no formato gravado ("A + B"). */
export function joinCommanders(names: string[]): string | undefined {
  return names.length ? names.join(' + ') : undefined
}
