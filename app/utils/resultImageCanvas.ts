/**
 * Desenha a imagem de resultado de um torneio (classificação final) num canvas,
 * na identidade das Ligas da Counter: fundo Roxo Magia com a estampa C, título
 * em Anton, data vazada em amarelo, bloco do campeão em Amarelo Energia e a
 * tabela em bloco branco com borda grossa e sombra sólida. Os nomes levam a arte
 * do comandante ao fundo, como no componente PlayerName.
 *
 * Desenhado direto no canvas (sem "print" do HTML) para sair igual em qualquer
 * celular e sem depender de largura de tela.
 */
import estampaUrl from '~/assets/img/brand/estampa-magia.svg'
import iconeUrl from '~/assets/img/brand/icone-c.png'
import type { CommanderArt } from '~/composables/useCommanderArt'
import { identityStops, layoutArts, mergeIdentity, splitCommanders, type ArtFocus } from '~/domain/commanders'
import { imageColumns, splitIntoColumns, type ResultImageData, type ResultImageRow } from '~/domain/resultImage'

const COLOR = {
  magia: '#422872',
  amarelo: '#FECF05',
  dark: '#1E172D',
  branco: '#FFFFFF',
  nevoa: '#F4F1FA',
  lilas: '#E4DCF2',
  tinta: '#55496B',
  claro: '#C9BFDD',
  destaque: '#FFF6CC',
}
const FONT = {
  display: 'Anton, Impact, sans-serif',
  sans: 'Jost, system-ui, sans-serif',
  num: 'Montserrat, system-ui, sans-serif',
}

const PAD = 56
const COL_W = 1088
const COL_GAP = 40
const HEAD_H = 64
const ROW_H = 80
const RADIUS = 36
const BORDER = 3
const SHADOW = 7
const CHAMPION_H = 148
const CHAMPION_LABEL_W = 210

/** Troféu (Material "emoji_events", arredondado), em caixa 24×24. */
const TROPHY = 'M19 5h-2V4c0-.55-.45-1-1-1H8c-.55 0-1 .45-1 1v1H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H8c-.55 0-1 .45-1 1s.45 1 1 1h8c.55 0 1-.45 1-1s-.45-1-1-1h-3v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2M5 8V7h2v3.82C5.84 10.4 5 9.3 5 8m14 0c0 1.3-.84 2.4-2 2.82V7h2z'

export interface ResultImageOptions {
  /** Arte de um comandante (nome da carta → arte em cache). */
  artOf?: (name: string) => CommanderArt
  /** `false` desenha sem as artes (ex.: se o navegador recusar exportar com elas). */
  withArt?: boolean
}

type Ctx = CanvasRenderingContext2D
interface LoadedArt { img: HTMLImageElement; focus: ArtFocus }
interface Tag { kind: 'trophy' | 'dark' | 'line'; label?: string }

// ---------------------------------------------------------------- carregamento

function loadImage(src: string, cors: boolean, timeoutMs = 10000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    if (cors) img.crossOrigin = 'anonymous'
    const timer = setTimeout(() => resolve(null), timeoutMs)
    img.onload = () => { clearTimeout(timer); resolve(img) }
    img.onerror = () => { clearTimeout(timer); resolve(null) }
    img.decoding = 'async'
    img.src = src
  })
}

async function loadFonts() {
  if (typeof document === 'undefined' || !document.fonts) return
  await Promise.all([
    `400 40px ${FONT.display}`,
    `500 20px ${FONT.sans}`,
    `600 20px ${FONT.sans}`,
    `600 20px ${FONT.num}`,
    `700 20px ${FONT.num}`,
  ].map(f => document.fonts.load(f).catch(() => [])))
}

// ---------------------------------------------------------------- texto

function font(ctx: Ctx, weight: number, size: number, family: string, spacing = 0) {
  ctx.font = `${weight} ${size}px ${family}`
  if ('letterSpacing' in ctx) (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${spacing}px`
}

/** Corta o texto com "…" para caber em `max` px. */
function fit(ctx: Ctx, text: string, max: number): string {
  if (max <= 0) return ''
  if (ctx.measureText(text).width <= max) return text
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (ctx.measureText(`${text.slice(0, mid).trimEnd()}…`).width <= max) lo = mid
    else hi = mid - 1
  }
  return lo ? `${text.slice(0, lo).trimEnd()}…` : ''
}

/** Quebra em até `maxLines` linhas; a última é cortada com "…". */
function wrap(ctx: Ctx, text: string, max: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!
    if (ctx.measureText(next).width <= max || !line) {
      line = next
      continue
    }
    if (lines.length === maxLines - 1) {
      line = `${line} ${words.slice(i).join(' ')}`
      break
    }
    lines.push(line)
    line = words[i]!
  }
  if (line) lines.push(lines.length === maxLines - 1 ? fit(ctx, line, max) : line)
  return lines
}

const upper = (s: string) => s.toLocaleUpperCase('pt-BR')

// ---------------------------------------------------------------- formas

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Bloco no estilo `.cg-block`: sombra sólida, fundo e borda grossa. Deixa o contexto recortado no interior. */
function block(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = COLOR.dark
  roundRect(ctx, x, y + SHADOW, w, h, RADIUS)
  ctx.fill()
  ctx.fillStyle = fill
  roundRect(ctx, x, y, w, h, RADIUS)
  ctx.fill()
}

function blockBorder(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.lineWidth = BORDER
  ctx.strokeStyle = COLOR.dark
  roundRect(ctx, x + BORDER / 2, y + BORDER / 2, w - BORDER, h - BORDER, RADIUS - BORDER / 2)
  ctx.stroke()
}

function trophy(ctx: Ctx, x: number, y: number, size: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 24, size / 24)
  ctx.fillStyle = color
  ctx.fill(new Path2D(TROPHY))
  ctx.restore()
}

function tagWidth(ctx: Ctx, tag: Tag, height: number): number {
  if (tag.kind === 'trophy') return height
  font(ctx, 700, Math.round(height * 0.5), FONT.num, 1)
  return ctx.measureText(upper(tag.label ?? '')).width + height * 0.8
}

function drawTag(ctx: Ctx, tag: Tag, x: number, cy: number, height: number): number {
  const w = tagWidth(ctx, tag, height)
  if (tag.kind === 'trophy') {
    trophy(ctx, x, cy - height / 2, height, COLOR.magia)
    return w
  }
  roundRect(ctx, x, cy - height / 2, w, height, height / 2)
  if (tag.kind === 'dark') {
    ctx.fillStyle = COLOR.dark
    ctx.fill()
    ctx.fillStyle = COLOR.amarelo
  }
  else {
    ctx.lineWidth = 2
    ctx.strokeStyle = COLOR.dark
    roundRect(ctx, x + 1, cy - height / 2 + 1, w - 2, height - 2, height / 2 - 1)
    ctx.stroke()
    ctx.fillStyle = COLOR.dark
  }
  font(ctx, 700, Math.round(height * 0.5), FONT.num, 1)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(upper(tag.label ?? ''), x + w / 2, cy + 1)
  ctx.textAlign = 'left'
  return w
}

// ---------------------------------------------------------------- nome com arte

/**
 * Arte(s) do comandante atrás do nome, como no PlayerName: transparente no
 * início, 18% onde o texto termina e opaca na borda direita; partners dividem
 * a faixa no meio com transição suave.
 */
function drawArts(ctx: Ctx, arts: LoadedArt[], x: number, y: number, w: number, h: number, nameEnd: number) {
  const width = Math.ceil(w)
  const height = Math.ceil(h)
  const { blend, regions } = layoutArts(arts.map(a => ({ iw: a.img.naturalWidth, ih: a.img.naturalHeight, focus: a.focus })), width, height, nameEnd)
  if (!regions.length) return
  const layer = document.createElement('canvas')
  layer.width = width
  layer.height = height
  const l = layer.getContext('2d')!
  regions.forEach((r, i) => {
    const target = i === 0 ? layer : document.createElement('canvas')
    if (i > 0) { target.width = width; target.height = height }
    const t = target.getContext('2d')!
    t.save()
    t.beginPath()
    t.rect(r.left, 0, r.width, height)
    t.clip()
    t.drawImage(arts[i]!.img, r.left + r.img.left, r.img.top, r.img.width, r.img.height)
    t.restore()
    if (i > 0) {
      const g = t.createLinearGradient(r.left, 0, r.left + blend, 0)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, '#000')
      t.globalCompositeOperation = 'destination-in'
      t.fillStyle = g
      t.fillRect(0, 0, width, height)
      l.drawImage(target, 0, 0)
    }
  })
  const mask = l.createLinearGradient(0, 0, width, 0)
  mask.addColorStop(0, 'rgba(0,0,0,0)')
  mask.addColorStop(Math.min(Math.max(nameEnd / width, 0.01), 0.99), 'rgba(0,0,0,.18)')
  mask.addColorStop(1, '#000')
  l.globalCompositeOperation = 'destination-in'
  l.fillStyle = mask
  l.fillRect(0, 0, width, height)
  ctx.drawImage(layer, x, y)
}

interface StripSpec {
  x: number
  y: number
  w: number
  h: number
  name: string
  commander?: string
  commanderText: string
  nameSize: number
  subSize: number
  padLeft: number
  border: number
  tags?: Tag[]
}

/** Faixa do jogador: arte ao fundo, nome em Anton, comandante embaixo e borda nas cores da identidade. */
function drawPlayerStrip(ctx: Ctx, s: StripSpec, artOf: ResultImageOptions['artOf'], loaded: Map<string, HTMLImageElement | null>) {
  const names = splitCommanders(s.commander)
  const arts = artOf ? names.map(artOf) : []
  const visible: LoadedArt[] = arts.flatMap((a) => {
    const img = a.info?.artUrl ? loaded.get(a.info.artUrl) : undefined
    return img ? [{ img, focus: a.focus }] : []
  })
  const known = arts.some(a => a.info && !a.info.missing)
  const identity = mergeIdentity(arts.map(a => a.info?.identity ?? ''))

  // Texto: no máximo ~60% da faixa quando há arte, para ela aparecer à direita.
  const maxText = (visible.length ? s.w * 0.6 : s.w - s.padLeft - 16) - s.padLeft
  const tags = s.tags ?? []
  const tagH = Math.round(s.nameSize * 0.78)
  const tagsW = tags.reduce((sum, t) => sum + tagWidth(ctx, t, tagH) + 10, 0)
  font(ctx, 400, s.nameSize, FONT.display, s.nameSize * 0.03)
  const name = fit(ctx, upper(s.name), maxText - tagsW)
  const nameW = ctx.measureText(name).width
  font(ctx, 500, s.subSize, FONT.sans)
  const sub = fit(ctx, s.commanderText, maxText)
  const subW = sub ? ctx.measureText(sub).width : 0
  const textEnd = s.padLeft + Math.max(nameW + tagsW, subW) + 8

  ctx.save()
  ctx.beginPath()
  ctx.rect(s.x, s.y, s.w, s.h)
  ctx.clip()
  if (visible.length) drawArts(ctx, visible, s.x, s.y, s.w, s.h, textEnd)

  const gap = sub ? s.subSize * 0.3 : 0
  const blockH = s.nameSize * 1.05 + (sub ? gap + s.subSize * 1.2 : 0)
  const top = s.y + (s.h - s.border - blockH) / 2
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = COLOR.dark
  font(ctx, 400, s.nameSize, FONT.display, s.nameSize * 0.03)
  const nameCy = top + (s.nameSize * 1.05) / 2
  ctx.fillText(name, s.x + s.padLeft, nameCy + s.nameSize * 0.04)
  let tx = s.x + s.padLeft + nameW + 10
  for (const tag of tags) tx += drawTag(ctx, tag, tx, nameCy, tagH) + 10
  if (sub) {
    font(ctx, 500, s.subSize, FONT.sans)
    ctx.fillStyle = COLOR.tinta
    ctx.fillText(sub, s.x + s.padLeft, top + s.nameSize * 1.05 + gap + (s.subSize * 1.2) / 2)
  }

  // Borda de baixo nas cores da identidade do(s) comandante(s).
  if (known) {
    const g = ctx.createLinearGradient(s.x, 0, s.x + s.w, 0)
    for (const stop of identityStops(identity)) g.addColorStop(stop.offset, stop.color)
    ctx.fillStyle = g
  }
  else {
    ctx.fillStyle = COLOR.lilas
  }
  ctx.fillRect(s.x, s.y + s.h - s.border, s.w, s.border)
  ctx.restore()
}

// ---------------------------------------------------------------- tabela

function rowTags(row: ResultImageRow): Tag[] {
  const tags: Tag[] = []
  if (row.champion) tags.push({ kind: 'trophy' })
  if (row.finalist) tags.push({ kind: 'dark', label: 'final' })
  if (row.byes) tags.push({ kind: 'dark', label: row.byes > 1 ? `${row.byes} byes` : 'bye' })
  if (row.dropped) tags.push({ kind: 'line', label: 'drop' })
  return tags
}

function drawCut(ctx: Ctx, x: number, w: number, y: number, label: string) {
  ctx.fillStyle = COLOR.dark
  ctx.fillRect(x, y - 4, w, 8)
  ctx.fillStyle = COLOR.amarelo
  ctx.fillRect(x, y - 2, w, 4)
  // Adesivo "Top N", inclinado como o .cg-sticker.
  font(ctx, 400, 20, FONT.display, 1.2)
  const sw = ctx.measureText(label).width + 36
  const sh = 38
  ctx.save()
  ctx.translate(x + w - 150 - sw / 2, y)
  ctx.rotate(-4 * Math.PI / 180)
  ctx.fillStyle = COLOR.dark
  roundRect(ctx, -sw / 2 + 3, -sh / 2 + 3, sw, sh, sh / 2)
  ctx.fill()
  ctx.fillStyle = COLOR.amarelo
  roundRect(ctx, -sw / 2, -sh / 2, sw, sh, sh / 2)
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = COLOR.dark
  ctx.stroke()
  ctx.fillStyle = COLOR.dark
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 0, 1)
  ctx.restore()
  ctx.textAlign = 'left'
}

function drawTable(
  ctx: Ctx, data: ResultImageData, rows: ResultImageRow[], x: number, y: number, w: number,
  cutBefore: boolean, opts: ResultImageOptions, loaded: Map<string, HTMLImageElement | null>,
) {
  const h = HEAD_H + rows.length * ROW_H + BORDER * 2
  block(ctx, x, y, w, h, COLOR.branco)
  ctx.save()
  roundRect(ctx, x, y, w, h, RADIUS)
  ctx.clip()

  const x0 = x + BORDER
  const iw = w - BORDER * 2
  // Colunas, da direita para a esquerda: pontos, desempates 3, 2 e 1, retrospecto.
  const ptsRight = x0 + iw - 28
  const TB_W = 100
  const tbCenters = data.tiebreakLabels.map((_, i, all) => ptsRight - 64 - 16 - TB_W / 2 - (all.length - 1 - i) * TB_W)
  const recCenter = (tbCenters[0] ?? ptsRight - 64) - TB_W / 2 - 58
  const nameLeft = x0 + 96
  const nameRight = recCenter - 48 - 14

  // Cabeçalho das colunas.
  let cy = y + BORDER
  ctx.fillStyle = COLOR.dark
  ctx.fillRect(x0, cy, iw, HEAD_H)
  font(ctx, 600, 16, FONT.sans, 2.7)
  ctx.fillStyle = COLOR.claro
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText('POS', x0 + 28, cy + HEAD_H / 2)
  ctx.fillText('JOGADOR · COMANDANTE', nameLeft + 8, cy + HEAD_H / 2)
  ctx.textAlign = 'center'
  ctx.fillText(upper(data.recordLabel), recCenter, cy + HEAD_H / 2)
  data.tiebreakLabels.forEach((label, i) => {
    font(ctx, 600, 11, FONT.sans, 1.6)
    ctx.fillStyle = COLOR.amarelo
    ctx.fillText(`DESEMPATE ${i + 1}`, tbCenters[i]!, cy + HEAD_H / 2 - 11)
    font(ctx, 600, 15, FONT.sans, 1.6)
    ctx.fillStyle = COLOR.claro
    ctx.fillText(upper(label), tbCenters[i]!, cy + HEAD_H / 2 + 10)
  })
  font(ctx, 600, 16, FONT.sans, 2.7)
  ctx.textAlign = 'right'
  ctx.fillText('PTS', ptsRight, cy + HEAD_H / 2)
  ctx.textAlign = 'left'
  cy += HEAD_H

  let cutAt: number | undefined = cutBefore ? cy : undefined
  rows.forEach((row, i) => {
    const ry = cy + i * ROW_H
    ctx.save()
    if (row.champion) {
      ctx.fillStyle = COLOR.destaque
      ctx.fillRect(x0, ry, iw, ROW_H)
    }
    if (row.dropped) ctx.globalAlpha = 0.5

    const podium = row.rank <= 3 && !row.dropped
    font(ctx, 400, 40, FONT.display)
    ctx.textBaseline = 'middle'
    const pos = String(row.rank).padStart(2, '0')
    if (podium) {
      ctx.lineWidth = 2
      ctx.strokeStyle = COLOR.magia
      ctx.strokeText(pos, x0 + 26, ry + ROW_H / 2 + 2)
    }
    else {
      ctx.fillStyle = COLOR.dark
      ctx.fillText(pos, x0 + 26, ry + ROW_H / 2 + 2)
    }

    drawPlayerStrip(ctx, {
      x: nameLeft, y: ry, w: nameRight - nameLeft, h: ROW_H - 2,
      name: row.name, commander: row.commander, commanderText: row.commanderText,
      nameSize: 30, subSize: 19, padLeft: 12, border: 3, tags: rowTags(row),
    }, opts.withArt === false ? undefined : opts.artOf, loaded)

    ctx.textBaseline = 'middle'
    font(ctx, 600, 22, FONT.num)
    ctx.fillStyle = COLOR.dark
    ctx.textAlign = 'center'
    ctx.fillText(row.record, recCenter, ry + ROW_H / 2)
    font(ctx, 600, 20, FONT.num)
    row.tiebreaks.forEach((value, t) => {
      ctx.fillStyle = t === row.tiebreaks.length - 1 ? COLOR.tinta : COLOR.dark
      ctx.fillText(value, tbCenters[t]!, ry + ROW_H / 2)
    })
    ctx.fillStyle = COLOR.dark
    font(ctx, 400, 46, FONT.display)
    ctx.textAlign = 'right'
    ctx.fillText(String(row.points), ptsRight, ry + ROW_H / 2 + 3)
    ctx.textAlign = 'left'
    ctx.restore()

    if (i < rows.length - 1) {
      ctx.fillStyle = COLOR.lilas
      ctx.fillRect(x0, ry + ROW_H - 2, iw, 2)
      if (data.cutLine && row.rank === data.cutLine) cutAt = ry + ROW_H - 1
    }
  })
  if (cutAt !== undefined && data.cutLine) drawCut(ctx, x0, iw, cutAt, `TOP ${data.cutLine}`)
  ctx.restore()
  blockBorder(ctx, x, y, w, h)
  return h
}

// ---------------------------------------------------------------- imagem

/** Gera a imagem de resultado. As artes que não carregarem (ou sem internet) ficam de fora. */
export async function renderResultImage(data: ResultImageData, opts: ResultImageOptions = {}): Promise<HTMLCanvasElement> {
  const columns = imageColumns(data.rows.length)
  const parts = splitIntoColumns(data.rows, columns)
  const W = PAD * 2 + columns * COL_W + (columns - 1) * COL_GAP
  const contentW = W - PAD * 2

  // Fontes, marca e artes.
  const artNames = [data.champion?.commander, ...data.rows.map(r => r.commander)].flatMap(c => splitCommanders(c))
  const artUrls = opts.withArt === false || !opts.artOf
    ? []
    : [...new Set(artNames.map(n => opts.artOf!(n).info?.artUrl).filter((u): u is string => !!u))]
  const [, estampa, icone, ...arts] = await Promise.all([
    loadFonts(),
    loadImage(estampaUrl, false),
    loadImage(iconeUrl, false),
    ...artUrls.map(u => loadImage(u, true)),
  ])
  const loaded = new Map(artUrls.map((u, i) => [u, arts[i] ?? null]))

  const canvas = document.createElement('canvas')
  let ctx = canvas.getContext('2d')!

  // Medidas do cabeçalho (dependem do título).
  let titleSize = columns === 1 ? 92 : 108
  let titleLines: string[] = []
  for (; titleSize >= 56; titleSize -= 4) {
    font(ctx, 400, titleSize, FONT.display)
    titleLines = wrap(ctx, upper(data.title), contentW, 2)
    if (titleLines.every(l => ctx.measureText(l).width <= contentW) && (titleLines.length === 1 || titleSize <= 80)) break
  }
  const dateSize = Math.round(titleSize * 0.72)
  const titleLH = titleSize * 1.02

  const brandH = 56
  const headerH = brandH + 30 + titleLines.length * titleLH + 8 + dateSize * 1.05 + 20 + 34
  const championH = data.champion ? CHAMPION_H + SHADOW + 36 : 0
  const tableH = Math.max(...parts.map(p => HEAD_H + p.length * ROW_H + BORDER * 2)) + SHADOW
  const footerH = 36 + 30 + (data.url ? 34 : 0)
  canvas.width = W
  canvas.height = Math.ceil(PAD + headerH + 40 + championH + tableH + footerH + PAD)
  ctx = canvas.getContext('2d')!

  // Fundo: Roxo Magia com a estampa C.
  ctx.fillStyle = COLOR.magia
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const pattern = estampa ? ctx.createPattern(estampa, 'repeat') : null
  if (pattern) {
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }

  // Marca.
  let y = PAD
  if (icone) ctx.drawImage(icone, PAD, y, brandH, brandH)
  font(ctx, 600, 20, FONT.sans, 4.4)
  ctx.fillStyle = COLOR.amarelo
  ctx.textBaseline = 'middle'
  ctx.fillText('COUNTER GAME HOUSE · COMMANDER', PAD + (icone ? brandH + 18 : 0), y + brandH / 2 + 1)
  // Selo "Resultado final", à direita.
  font(ctx, 600, 17, FONT.sans, 3)
  const seal = 'RESULTADO FINAL'
  const sealW = ctx.measureText(seal).width + 40
  roundRect(ctx, W - PAD - sealW, y + 8, sealW, 40, 20)
  ctx.fillStyle = COLOR.amarelo
  ctx.fill()
  ctx.fillStyle = COLOR.dark
  ctx.textAlign = 'center'
  ctx.fillText(seal, W - PAD - sealW / 2 + 1.5, y + 29)
  ctx.textAlign = 'left'
  y += brandH + 30

  // Título, data vazada e resumo.
  font(ctx, 400, titleSize, FONT.display)
  ctx.fillStyle = COLOR.branco
  ctx.textBaseline = 'alphabetic'
  for (const line of titleLines) {
    y += titleLH
    ctx.fillText(line, PAD, y - titleSize * 0.12)
  }
  y += 8 + dateSize * 1.05
  font(ctx, 400, dateSize, FONT.display)
  ctx.lineWidth = 3
  ctx.strokeStyle = COLOR.amarelo
  ctx.strokeText(upper(data.date), PAD, y - dateSize * 0.12)
  y += 20
  font(ctx, 500, 26, FONT.sans)
  ctx.fillStyle = COLOR.claro
  ctx.textBaseline = 'middle'
  ctx.fillText(fit(ctx, [data.summary, ...data.tags].join(' · '), contentW), PAD, y + 17)
  y += 34 + 40

  // Campeão.
  if (data.champion) {
    const h = CHAMPION_H
    block(ctx, PAD, y, contentW, h, COLOR.amarelo)
    ctx.save()
    roundRect(ctx, PAD, y, contentW, h, RADIUS)
    ctx.clip()
    trophy(ctx, PAD + 34, y + 28, 52, COLOR.dark)
    font(ctx, 600, 18, FONT.sans, 4)
    ctx.fillStyle = COLOR.dark
    ctx.textBaseline = 'middle'
    ctx.fillText('CAMPEÃO', PAD + 36, y + h - 40)
    ctx.fillStyle = COLOR.dark
    ctx.fillRect(PAD + CHAMPION_LABEL_W, y, BORDER, h)
    const sx = PAD + CHAMPION_LABEL_W + BORDER
    const sw = contentW - CHAMPION_LABEL_W - BORDER * 2
    ctx.fillStyle = COLOR.branco
    ctx.fillRect(sx, y + BORDER, sw, h - BORDER * 2)
    drawPlayerStrip(ctx, {
      x: sx, y: y + BORDER, w: sw, h: h - BORDER * 2,
      name: data.champion.name, commander: data.champion.commander, commanderText: data.champion.commanderText,
      nameSize: 54, subSize: 24, padLeft: 28, border: 5,
    }, opts.withArt === false ? undefined : opts.artOf, loaded)
    ctx.restore()
    blockBorder(ctx, PAD, y, contentW, h)
    y += h + SHADOW + 36
  }

  // Classificação (uma ou duas colunas).
  const cutRowIndex = data.cutLine ? data.rows.findIndex(r => r.rank === data.cutLine) : -1
  let offset = 0
  parts.forEach((rows, c) => {
    // Linha do top cut caindo bem na virada de coluna: desenha no topo da coluna seguinte.
    const cutBefore = cutRowIndex >= 0 && c > 0 && cutRowIndex === offset - 1
    drawTable(ctx, data, rows, PAD + c * (COL_W + COL_GAP), y, COL_W, cutBefore, opts, loaded)
    offset += rows.length
  })
  y += tableH + 36

  // Rodapé.
  ctx.textBaseline = 'middle'
  font(ctx, 500, 21, FONT.sans)
  ctx.fillStyle = COLOR.claro
  ctx.fillText(fit(ctx, data.tiebreakers, contentW), PAD, y + 15)
  y += 30
  if (data.url) {
    y += 4
    font(ctx, 600, 23, FONT.sans, 0.5)
    ctx.fillStyle = COLOR.amarelo
    ctx.fillText(fit(ctx, `Rodadas, listas e mesas: ${data.url}`, contentW), PAD, y + 15)
  }
  return canvas
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Não foi possível gerar a imagem.'))), 'image/png')
    }
    catch (e) {
      reject(e as Error)
    }
  })
}
