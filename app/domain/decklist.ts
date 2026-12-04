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
 * Seções reconhecidas: About/Sobre, Commander, Companion, Deck, Sideboard.
 * O código da coleção e o número são opcionais.
 *
 * Tamanho aceito (erro fora disso): exatamente 100 cartas contando o(s)
 * comandante(s) — partner e Background incluídos —, ou 101 com um companion.
 * Sideboard/maybeboard não conta. Sem lista nenhuma (0 cartas) também vale:
 * é o campo em branco, para informar só o comandante ou nada.
 * O banco confere a mesma regra nas inscrições online
 * (`decklist_error`, supabase/migrations/20261207000000_tamanho_da_lista.sql):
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

const SECTION_HEADERS: Record<string, DeckSection | 'about'> = {
  about: 'about',
  sobre: 'about',
  commander: 'commander',
  comandante: 'commander',
  companion: 'companion',
  companheiro: 'companion',
  deck: 'deck',
  sideboard: 'sideboard',
  maybeboard: 'sideboard',
}

const CARD_LINE = /^(\d+)\s*x?\s+(.+?)(?:\s+\(([A-Za-z0-9_]{2,8})\)(?:\s+(\S+))?)?\s*$/

/** Terrenos básicos e cartas que permitem qualquer número de cópias (com limite, quando houver). */
const BASICS = new Set([
  'plains', 'island', 'swamp', 'mountain', 'forest', 'wastes',
  'snow-covered plains', 'snow-covered island', 'snow-covered swamp', 'snow-covered mountain', 'snow-covered forest', 'snow-covered wastes',
])
const ANY_NUMBER: Record<string, number> = {
  'relentless rats': Infinity,
  'shadowborn apostle': Infinity,
  'persistent petitioners': Infinity,
  'rat colony': Infinity,
  'dragon\'s approach': Infinity,
  'slime against humanity': Infinity,
  'templar knight': Infinity,
  'hare apparent': Infinity,
  'cid, timeless artificer': Infinity,
  'tempest hawk': Infinity,
  'seven dwarves': 7,
  'nazgûl': 9,
  'nazgul': 9,
}

function copyLimit(name: string): number {
  const key = name.toLowerCase()
  if (BASICS.has(key)) return Infinity
  return ANY_NUMBER[key] ?? 1
}

/** Nome sem a face de trás de cartas dupla-face ("A // B" → "A"). */
function frontFace(name: string): string {
  return name.split(/\s*\/\/\s*/)[0]!.trim()
}

export function parseArenaDecklist(text: string): ParsedDeck {
  const cards: DeckCard[] = []
  const errors: string[] = []
  const warnings: string[] = []
  let deckName: string | undefined
  let section: DeckSection | 'about' | undefined
  let sawHeader = false

  const lines = text.replace(/\r/g, '').split('\n')
  lines.forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('//') || line.startsWith('#')) return

    const header = SECTION_HEADERS[line.toLowerCase().replace(/:$/, '')]
    if (header) {
      section = header
      sawHeader = true
      return
    }
    if (section === 'about') {
      const match = line.match(/^name\s+(.+)$/i)
      if (match) deckName = match[1]!.trim()
      return
    }

    const match = line.match(CARD_LINE)
    if (!match) {
      errors.push(`Linha ${i + 1} não reconhecida: “${line}”`)
      return
    }
    cards.push({
      quantity: Number(match[1]),
      name: match[2]!.trim(),
      set: match[3]?.toUpperCase(),
      collectorNumber: match[4],
      section: (section ?? 'deck') as DeckSection,
    })
  })

  // Sem seção "Commander": algumas ferramentas colocam o comandante sozinho
  // depois de uma linha em branco no fim da lista.
  if (!cards.some(c => c.section === 'commander') && !sawHeader) {
    const blocks = text.replace(/\r/g, '').trim().split(/\n\s*\n/)
    const last = blocks.length > 1 ? blocks[blocks.length - 1]!.trim().split('\n') : []
    if (last.length >= 1 && last.length <= 2) {
      for (const l of last) {
        const name = l.trim().match(CARD_LINE)?.[2]?.trim()
        const card = name ? cards.find(c => c.name === name && c.section === 'deck') : undefined
        if (card) card.section = 'commander'
      }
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
