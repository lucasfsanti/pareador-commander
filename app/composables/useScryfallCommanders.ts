/**
 * Busca e validação de comandantes no Scryfall.
 *
 * - `searchCommanders`: sugestões enquanto o usuário digita (`is:commander`);
 * - `canonicalCommander`: confere nome a nome com busca exata
 *   (`!"nome" is:commander`, e em português com `lang:pt`) e devolve o texto a gravar, com os nomes oficiais
 *   (cartas de duas faces: "Frente // Verso") na ordem fixa de `orderCommanders`.
 *   Só passa o que o Scryfall reconhece como carta que pode ser comandante.
 */
import { cardKey, joinCommanders, orderCommanders, type CommanderCard } from '~/domain/commanders'

const SCRYFALL = 'https://api.scryfall.com'

export interface CommanderOption extends CommanderCard {
  /** Recorte da arte, para a lista de sugestões. */
  image?: string
}

interface ScryfallCard {
  name: string
  type_line: string
  image_uris?: { art_crop?: string }
  card_faces?: { name: string; image_uris?: { art_crop?: string } }[]
}

/** Nome digitado (sem diferenciar maiúsculas) → carta, ou `null` se não é comandante. */
const exact = new Map<string, CommanderOption | null>()

function toOption(card: ScryfallCard): CommanderOption {
  return {
    name: card.name,
    type_line: card.type_line,
    image: card.image_uris?.art_crop ?? card.card_faces?.[0]?.image_uris?.art_crop,
  }
}

function remember(option: CommanderOption, card?: ScryfallCard) {
  exact.set(cardKey(option.name), option)
  for (const face of card?.card_faces ?? []) exact.set(cardKey(face.name), option)
}

// O Scryfall pede no máximo ~10 requisições por segundo (vale para todos os pedidos do app).
let lastCall = 0
export async function throttle() {
  const wait = lastCall + 110 - Date.now()
  lastCall = Math.max(Date.now(), lastCall + 110)
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
}

async function search(query: string, signal?: AbortSignal): Promise<ScryfallCard[]> {
  await throttle()
  const url = `${SCRYFALL}/cards/search?q=${encodeURIComponent(query)}&unique=cards&order=name`
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal })
  if (res.status === 404) return []
  if (!res.ok) throw new Error(`Scryfall respondeu ${res.status}`)
  return ((await res.json()) as { data: ScryfallCard[] }).data
}

/** Sugestões de comandantes para o que foi digitado (no máximo 20). */
export async function searchCommanders(term: string, signal?: AbortSignal): Promise<CommanderOption[]> {
  const clean = term.replace(/["()]/g, ' ').trim()
  if (clean.length < 2) return []
  const cards = (await search(`is:commander ${clean}`, signal)).slice(0, 20)
  return cards.map((card) => {
    const option = toOption(card)
    remember(option, card)
    return option
  })
}

/** A carta com exatamente este nome, se puder ser comandante; `null` se não existir ou não puder. */
export async function findCommander(name: string): Promise<CommanderOption | null> {
  const key = cardKey(name)
  if (exact.has(key)) return exact.get(key)!
  const exactName = `!"${name.replace(/"/g, '')}" is:commander`
  // Nome em inglês; se não achar, o nome impresso em português (a carta volta com o nome oficial em inglês).
  const card = (await search(exactName))[0] ?? (await search(`lang:pt ${exactName}`))[0]
  const option = card ? toOption(card) : null
  if (option) remember(option, card)
  else exact.set(key, null)
  return option
}

/**
 * Confere os comandantes no Scryfall e devolve o texto a gravar ("A + B"), ou
 * `undefined` sem comandante. Lança erro com mensagem para o usuário se algum
 * nome não for um comandante ou se o Scryfall não responder.
 */
export async function canonicalCommander(names: string[]): Promise<string | undefined> {
  const wanted = names.map(n => n.trim()).filter(Boolean)
  if (!wanted.length) return undefined
  if (wanted.length > 2) throw new Error('No máximo 2 comandantes (partner ou Background).')
  const cards: CommanderOption[] = []
  for (const name of wanted) {
    let card: CommanderOption | null
    try {
      card = await findCommander(name)
    }
    catch {
      throw new Error('Não foi possível conferir o comandante no Scryfall. Verifique a internet e tente de novo.')
    }
    if (!card) throw new Error(`“${name}” não é um comandante no Scryfall. Escolha o nome na lista de sugestões.`)
    cards.push(card)
  }
  if (cards.length === 2 && cardKey(cards[0]!.name) === cardKey(cards[1]!.name)) throw new Error('O mesmo comandante foi escolhido duas vezes.')
  return joinCommanders(orderCommanders(cards))
}
