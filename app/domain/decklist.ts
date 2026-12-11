/**
 * Leitura de listas no formato de exportação do MTG Arena (também gerado por
 * Moxfield, Archidekt, LigaMagic etc. na exportação para MTG Arena):
 *
 *   Commander
 *   1 Kinnan, Bonder Prodigy (IKO) 192
 *
 *   Deck
 *   1 Arcane Signet (ELD) 331
 *   1 Island (UND) 89
 *
 * Seções reconhecidas (com ou sem ":" e "(N)" no fim, ou "//" no começo):
 * About/Sobre, Commander(s)/Comandante(s), Companion(s)/Companheiro,
 * Deck/Main/Mainboard, Sideboard, Maybeboard/Maybe/Considering, Tokens.
 * O código da coleção e o número são opcionais. Marcas no fim da linha
 * (`*F*`, `*E*`, `*CMDR*`, `[Categoria]` e `^etiqueta^` do Archidekt) não
 * entram no nome: `*CMDR*` e a categoria Commander indicam o comandante, e
 * `{noDeck}` (Maybeboard/Sideboard do Archidekt) tira a carta da contagem.
 * Sem seção Commander, o comandante também é reconhecido sozinho no fim da
 * lista ou, no formato MTGO, no Sideboard (1 ou 2 cartas que completam 100).
 * Quantidade 0 é erro.
 *
 * Tamanho aceito (erro fora disso): exatamente 100 cartas contando o(s)
 * comandante(s) — partner e Background incluídos —, ou 101 com um companion.
 * Sideboard/maybeboard não conta. Sem lista nenhuma (0 cartas) também vale:
 * é o campo em branco, para informar só o comandante ou nada.
 * O banco confere a mesma regra nas inscrições online
 * (`decklist_error`, supabase/migrations/20261215000000_validacao_das_listas.sql):
 * mudou aqui, mude lá.
 */

export type DeckSection = 'commander' | 'companion' | 'deck' | 'sideboard'

export interface DeckCard {
  quantity: number
  name: string
  set?: string
  collectorNumber?: string
  section: DeckSection
}

export interface ParsedDeck {
  name?: string
  cards: DeckCard[]
  commanders: string[]
  /** Comandante(s) + deck principal (sem sideboard e companion). */
  mainCount: number
  /** Cartas da seção Companion. */
  companionCount: number
  errors: string[]
  warnings: string[]
}

type ParseSection = DeckSection | 'about' | 'side'

/**
 * Cabeçalhos de seção, em minúsculas e sem ":" e "(N)" no fim nem "//" no
 * começo. `side` é o Sideboard de verdade (formato MTGO: pode trazer o
 * comandante); as demais seções que não contam ficam em `sideboard`.
 */
const SECTION_HEADERS: Record<string, ParseSection> = {
  'about': 'about',
  'sobre': 'about',
  'commander': 'commander',
  'commanders': 'commander',
  'comandante': 'commander',
  'comandantes': 'commander',
  'companion': 'companion',
  'companions': 'companion',
  'companheiro': 'companion',
  'deck': 'deck',
  'main': 'deck',
  'mainboard': 'deck',
  'main deck': 'deck',
  'maindeck': 'deck',
  'sideboard': 'side',
  'side': 'side',
  'maybeboard': 'sideboard',
  'maybe': 'sideboard',
  'considering': 'sideboard',
  'tokens': 'sideboard',
  'token': 'sideboard',
}

/** Seção do cabeçalho na linha, ou undefined se não for cabeçalho. */
function sectionHeader(line: string): ParseSection | undefined {
  const key = line.toLowerCase()
    .replace(/^\/\/\s*/, '')
    .replace(/\s*:$/, '')
    .replace(/\s*\(\d+\)$/, '')
    .trim()
  return SECTION_HEADERS[key]
}

const CARD_LINE = /^(\d+)\s*x?\s+(.+?)(?:\s+\(([A-Za-z0-9_]{2,8})\)(?:\s+(\S+))?)?\s*$/

/**
 * Marcas que alguns sites põem no fim da linha e não fazem parte do nome:
 * `*F*` (foil), `*E*` (etched), `*CMDR*` (comandante, TappedOut),
 * `[Categoria]` e `^etiqueta^` (Archidekt).
 */
const TRAILING_MARK = /\s+(\*[A-Za-z]+\*|\[[^\]]*\]|\^[^^]*\^)$/

/** Tira as marcas do fim da linha e diz o que elas indicam sobre a carta. */
function stripMarks(line: string): { line: string; commander: boolean; outsideDeck: boolean } {
  let rest = line
  let commander = false
  let outsideDeck = false
  let match: RegExpMatchArray | null
  while ((match = rest.match(TRAILING_MARK))) {
    const mark = match[1]!
    if (/^\*cmdr\*$/i.test(mark)) commander = true
    if (mark.startsWith('[')) {
      // Archidekt: "[Commander{top}]", "[Maybeboard{noDeck}{noPrice}]", "[Ramp,Draw]"
      if (/\{nodeck\}/i.test(mark)) outsideDeck = true
      const categories = mark.slice(1, -1).split(',').map(c => c.replace(/\{[^}]*\}/g, '').trim().toLowerCase())
      if (categories.includes('commander')) commander = true
    }
    rest = rest.slice(0, match.index).trimEnd()
  }
  return { line: rest, commander, outsideDeck }
}

/** Terrenos básicos (em inglês e em português, sem acentos: veja `plainName`) e cartas que permitem qualquer número de cópias (com limite, quando houver). */
const BASICS = new Set([
  'plains', 'island', 'swamp', 'mountain', 'forest', 'wastes',
  'snow-covered plains', 'snow-covered island', 'snow-covered swamp', 'snow-covered mountain', 'snow-covered forest', 'snow-covered wastes',
  'planicie', 'ilha', 'pantano', 'montanha', 'floresta', 'ermo',
  'planicie nevada', 'ilha nevada', 'pantano nevado', 'montanha nevada', 'floresta nevada', 'ermos nevados',
  'planicie da neve', 'ilha da neve', 'pantano da neve', 'montanha da neve', 'floresta da neve',
])
/** "A deck can have any number of cards named…" (Scryfall: `fo:"a deck can have"`). */
const ANY_NUMBER: Record<string, number> = {
  'relentless rats': Infinity,
  'shadowborn apostle': Infinity,
  'persistent petitioners': Infinity,
  'rat colony': Infinity,
  'dragon\'s approach': Infinity,
  'sphinx\'s approach': Infinity,
  'slime against humanity': Infinity,
  'templar knight': Infinity,
  'hare apparent': Infinity,
  'cid, timeless artificer': Infinity,
  'tempest hawk': Infinity,
  'seven dwarves': 7,
  'nazgul': 9,
}

/** Nome para comparar: minúsculas e sem acentos ("Planície" = "Planicie", "Nazgûl" = "Nazgul"). */
function plainName(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function copyLimit(name: string): number {
  const key = plainName(name)
  if (BASICS.has(key)) return Infinity
  return ANY_NUMBER[key] ?? 1
}

/** Nome sem a face de trás de cartas dupla-face ("A // B" → "A"). */
function frontFace(name: string): string {
  return name.split(/\s*\/\/\s*/)[0]!.trim()
}

export function parseArenaDecklist(text: string): ParsedDeck {
  const cards: DeckCard[] = []
  /** Cartas da seção Sideboard (não do Maybeboard/Tokens): no formato MTGO, é onde fica o comandante. */
  const side: DeckCard[] = []
  const errors: string[] = []
  const warnings: string[] = []
  let deckName: string | undefined
  let section: ParseSection | undefined
  let sawHeader = false

  const lines = text.replace(/\r/g, '').split('\n')
  lines.forEach((raw, i) => {
    const trimmed = raw.trim()
    if (!trimmed) return

    const header = sectionHeader(trimmed)
    if (header) {
      section = header
      sawHeader = true
      return
    }
    if (trimmed.startsWith('//') || trimmed.startsWith('#')) return
    if (section === 'about') {
      const match = trimmed.match(/^name\s+(.+)$/i)
      if (match) deckName = match[1]!.trim()
      return
    }

    const marks = stripMarks(trimmed)
    const match = marks.line.match(CARD_LINE)
    if (!match) {
      errors.push(`Linha ${i + 1} não reconhecida: “${trimmed}”`)
      return
    }
    const quantity = Number(match[1])
    if (quantity === 0) {
      errors.push(`Linha ${i + 1} com quantidade 0: “${trimmed}”`)
      return
    }
    let cardSection: DeckSection = section === 'side' ? 'sideboard' : (section ?? 'deck')
    if (marks.outsideDeck) cardSection = 'sideboard'
    else if (marks.commander && cardSection === 'deck') cardSection = 'commander'
    const card: DeckCard = {
      quantity,
      name: match[2]!.trim(),
      set: match[3]?.toUpperCase(),
      collectorNumber: match[4],
      section: cardSection,
    }
    cards.push(card)
    if (section === 'side' && !marks.outsideDeck) side.push(card)
  })

  // Sem seção "Commander": algumas ferramentas colocam o comandante sozinho
  // depois de uma linha em branco no fim da lista.
  if (!cards.some(c => c.section === 'commander') && !sawHeader) {
    const blocks = text.replace(/\r/g, '').trim().split(/\n\s*\n/)
    const last = blocks.length > 1 ? blocks[blocks.length - 1]!.trim().split('\n') : []
    if (last.length >= 1 && last.length <= 2) {
      for (const l of last) {
        const name = stripMarks(l.trim()).line.match(CARD_LINE)?.[2]?.trim()
        const card = name ? cards.find(c => c.name === name && c.section === 'deck') : undefined
        if (card) card.section = 'commander'
      }
    }
  }

  // Formato MTGO: o comandante vai no Sideboard. Sem seção "Commander", um
  // Sideboard de 1 ou 2 cartas que completa exatamente 100 é o(s) comandante(s).
  if (!cards.some(c => c.section === 'commander' || c.section === 'companion')) {
    const sideCount = side.reduce((sum, c) => sum + c.quantity, 0)
    const deckCount = cards.filter(c => c.section === 'deck').reduce((sum, c) => sum + c.quantity, 0)
    if (sideCount >= 1 && sideCount <= 2 && deckCount + sideCount === 100) {
      for (const c of side) c.section = 'commander'
    }
  }

  const commanders = cards.filter(c => c.section === 'commander').map(c => frontFace(c.name))
  const main = cards.filter(c => c.section === 'commander' || c.section === 'deck')
  const mainCount = main.reduce((sum, c) => sum + c.quantity, 0)
  const companionCount = cards.filter(c => c.section === 'companion').reduce((sum, c) => sum + c.quantity, 0)

  if (cards.length === 0 && errors.length === 0) errors.push('Nenhuma carta na lista. Para se inscrever sem lista, deixe o campo em branco.')
  if (cards.length && commanders.length === 0) warnings.push('Comandante não identificado: inclua a seção “Commander”.')
  if (commanders.length > 2) warnings.push(`${commanders.length} cartas na seção Commander (o normal é 1, ou 2 com Partner/Background).`)
  if (companionCount > 1) errors.push(`${companionCount} cartas na seção Companion; só pode haver um companion.`)
  else if (cards.length && mainCount !== 100) {
    errors.push(companionCount
      ? `A lista tem ${mainCount + companionCount} cartas contando o(s) comandante(s) e o companion; precisa ter exatamente 101.`
      : `A lista tem ${mainCount} cartas contando o(s) comandante(s); precisa ter exatamente 100 (101 com companion).`)
  }

  const copies = new Map<string, number>()
  for (const c of main) {
    const key = frontFace(c.name)
    copies.set(key, (copies.get(key) ?? 0) + c.quantity)
  }
  for (const [name, count] of copies) {
    const limit = copyLimit(name)
    if (count > limit) warnings.push(`${count} cópias de “${name}” (singleton${limit > 1 ? `, máximo ${limit}` : ''}).`)
  }

  return { name: deckName, cards, commanders, mainCount, companionCount, errors, warnings }
}
