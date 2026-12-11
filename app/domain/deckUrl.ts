/**
 * Link do deck num site de listas (Moxfield, Archidekt, LigaMagic…), cadastrado
 * junto com a lista para quem quiser ver o deck com as imagens das cartas.
 *
 * Opcional e independente da lista: o jogador pode mandar só a lista, só o link
 * ou os dois. Como a lista, o link revela o deck, então segue a mesma regra de
 * privacidade (secreto até o fim do torneio).
 *
 * O banco aceita o mesmo formato (`registrations.deck_url`,
 * supabase/migrations/20261213000000_link_do_deck.sql): http(s), sem espaços,
 * até `DECK_URL_MAX` caracteres. Mudou num lugar, mude no outro.
 */

export const DECK_URL_MAX = 500

export const DECK_URL_ERROR = 'Link inválido: cole o endereço do deck no site (ex.: https://moxfield.com/decks/…).'

/** Sites conhecidos, pelo domínio (sem "www."), com o nome como aparece no botão. */
const SITES: Record<string, string> = {
  'moxfield.com': 'Moxfield',
  'archidekt.com': 'Archidekt',
  'ligamagic.com.br': 'LigaMagic',
  'mtggoldfish.com': 'MTGGoldfish',
  'tappedout.net': 'TappedOut',
  'deckstats.net': 'Deckstats',
  'aetherhub.com': 'AetherHub',
  'edhrec.com': 'EDHREC',
  'scryfall.com': 'Scryfall',
  'manabox.app': 'ManaBox',
  'decklist.gg': 'Decklist.gg',
  'untap.in': 'Untap',
  'cubecobra.com': 'Cube Cobra',
}

export type DeckUrlCheck = { ok: true; url: string | undefined } | { ok: false; error: string }

/**
 * Confere e normaliza o link digitado ou colado: tira espaços das pontas e põe
 * `https://` quando falta (ex.: "moxfield.com/decks/abc"). Em branco é válido
 * (sem link).
 */
export function checkDeckUrl(text?: string | null): DeckUrlCheck {
  const raw = text?.trim() ?? ''
  if (!raw) return { ok: true, url: undefined }
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`
  if (/\s/.test(withScheme) || withScheme.length > DECK_URL_MAX) return { ok: false, error: DECK_URL_ERROR }
  let parsed: URL
  try {
    parsed = new URL(withScheme)
  }
  catch {
    return { ok: false, error: DECK_URL_ERROR }
  }
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !/\.[a-z]{2,}$/i.test(parsed.hostname))
    return { ok: false, error: DECK_URL_ERROR }
  return { ok: true, url: withScheme }
}

/** O link pronto para gravar, ou `undefined` se estiver em branco ou não for um endereço válido. */
export function normalizeDeckUrl(text?: string | null): string | undefined {
  const check = checkDeckUrl(text)
  return check.ok ? check.url : undefined
}

/** Texto colado é só um link (sem quebras de linha), e não uma lista. */
export function looksLikeDeckUrl(text: string): boolean {
  const raw = text.trim()
  return /^(https?:\/\/|www\.)\S+$/i.test(raw) && checkDeckUrl(raw).ok
}

/** Nome do site para o botão: "Moxfield", "LigaMagic"… ou o domínio, para os demais. */
export function deckSiteName(url: string): string {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  }
  catch {
    return 'Link do deck'
  }
  const known = Object.keys(SITES).find(domain => host === domain || host.endsWith(`.${domain}`))
  return known ? SITES[known]! : host
}
