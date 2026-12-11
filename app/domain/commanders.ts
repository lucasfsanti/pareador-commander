/**
 * Regras puras (sem Vue) para mostrar a arte dos comandantes atrás do nome
 * do jogador: separar parceiros, montar o degradê das cores e posicionar a arte
 * para que o ponto de interesse (rosto ou recorte inteligente) apareça.
 */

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

export type FocusSource = 'face' | 'smart' | 'manual' | 'default'

export interface ArtFocus {
  /** Ponto de interesse, em fração da largura/altura da arte (0–1). */
  fx: number
  fy: number
  source: FocusSource
}

/** Sem análise ainda: centro, um pouco acima do meio (onde costuma estar o personagem). */
export const DEFAULT_FOCUS: ArtFocus = { fx: 0.5, fy: 0.4, source: 'default' }

export interface FaceBox { x: number; y: number; width: number; height: number; score: number }

/** Confiança mínima do detector de rostos; abaixo disso há muitos falsos positivos em ilustrações. */
export const FACE_MIN_SCORE = 0.2

/**
 * Escolhe o rosto principal (confiança × tamanho) e devolve o foco na altura
 * dos olhos. `undefined` quando não há rosto confiável.
 */
export function focusFromFaces(faces: FaceBox[], imageWidth: number, imageHeight: number): ArtFocus | undefined {
  const valid = faces.filter(f => f.score >= FACE_MIN_SCORE && f.width > 0 && f.height > 0)
  if (!valid.length || !imageWidth || !imageHeight) return undefined
  const best = valid.reduce((a, b) => (b.score * Math.sqrt(b.width * b.height) > a.score * Math.sqrt(a.width * a.height) ? b : a))
  return {
    fx: clamp01((best.x + best.width / 2) / imageWidth),
    fy: clamp01((best.y + best.height * 0.45) / imageHeight),
    source: 'face',
  }
}

export interface ArtInput {
  /** Tamanho natural da arte. */
  iw: number
  ih: number
  focus: ArtFocus
}

export interface ArtPlacement {
  /** Região (faixa horizontal) do componente ocupada por esta arte, em px. */
  left: number
  width: number
  /** Posição e tamanho da imagem dentro da região, em px. */
  img: { left: number; top: number; width: number; height: number }
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)
const clamp01 = (v: number) => clamp(v, 0, 1)

/**
 * Posiciona a arte numa região para o foco cair em `tx` (normalmente o meio da
 * faixa onde a arte já está visível), sempre cobrindo a região inteira.
 * Rostos permitem um zoom maior que o recorte inteligente.
 */
export function placeArt(art: ArtInput, regionWidth: number, height: number, tx: number): ArtPlacement['img'] {
  const { iw, ih, focus } = art
  const fx = clamp(focus.fx, 0.001, 0.999)
  const cover = Math.max(regionWidth / iw, height / ih)
  const zmax = focus.source === 'face' || focus.source === 'manual' ? 2.2 : 1.9
  const need = Math.max(cover * 1.15, tx / (fx * iw), (regionWidth - tx) / ((1 - fx) * iw))
  const s = Math.min(need, cover * zmax)
  const width = iw * s
  const h = ih * s
  return {
    width,
    height: h,
    left: clamp(tx - fx * width, regionWidth - width, 0),
    top: clamp(height / 2 - focus.fy * h, height - h, 0),
  }
}

/**
 * Layout das artes no componente do nome:
 * - uma arte: cobre o componente; o foco vai para o meio da faixa depois do nome;
 * - duas artes (partner/background): dividem o componente no meio, com uma
 *   transição suave de `blend` px; cada uma tem o foco no meio da sua metade visível.
 * `nameEnd` é onde termina o texto do nome (px a partir da esquerda).
 */
export function layoutArts(arts: ArtInput[], width: number, height: number, nameEnd: number): { blend: number; regions: ArtPlacement[] } {
  if (!arts.length || width <= 0 || height <= 0) return { blend: 0, regions: [] }
  const fs = clamp(nameEnd, 0, width)
  if (arts.length === 1) {
    const tx = (fs + width) / 2
    return { blend: 0, regions: [{ left: 0, width, img: placeArt(arts[0]!, width, height, tx) }] }
  }
  const mid = width / 2
  const blend = Math.round(Math.min(160, width * 0.2))
  const first = { left: 0, right: mid + blend / 2, v0: Math.min(fs, mid - 40), v1: mid }
  const second = { left: mid - blend / 2, right: width, v0: mid, v1: width }
  return {
    blend,
    regions: [first, second].map((g, i) => {
      const w = g.right - g.left
      return { left: g.left, width: w, img: placeArt(arts[i]!, w, height, (g.v0 + g.v1) / 2 - g.left) }
    }),
  }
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
