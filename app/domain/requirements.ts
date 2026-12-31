/**
 * Comandante e lista obrigatórios na inscrição (pedido do Lucas em 2026-12-31).
 *
 * O organizador escolhe, nas regras do torneio, um de três níveis: Livre (nada
 * obrigatório), Comandante, ou Lista (a lista e o comandante). A lista conta com
 * o texto ou só com o link do deck. O comandante conta quando foi escolhido no
 * seletor ou quando a lista o identifica. Ausente nas regras (backups antigos): livre.
 *
 * A mesma regra está no banco, em `register_for_tournament` (migração
 * `20261222000000_comandante_e_lista_obrigatorios.sql`). Mudou num lugar, mude no outro.
 */
import type { DeckRequirement, Player, TournamentSettings } from './types'

export type Requirement = 'commander' | 'decklist'

type RequirementSettings = Pick<TournamentSettings, 'deckRequirement'>
type EntryDeck = Pick<Player, 'commander' | 'decklist' | 'deckUrl'>

/** As opções do seletor nas regras do torneio. */
export const DECK_REQUIREMENT_OPTIONS: { value: DeckRequirement; label: string; description: string }[] = [
  { value: 'none', label: 'Livre', description: 'Comandante e lista são opcionais: dá para se inscrever só com o nome.' },
  { value: 'commander', label: 'Comandante', description: 'Ninguém se inscreve sem o comandante, escolhido no seletor ou lido da lista. A lista é opcional.' },
  { value: 'decklist', label: 'Lista', description: 'Ninguém se inscreve sem a lista do deck (ou o link dele) e o comandante.' },
]

/** O que este torneio exige na inscrição. */
export function requirementsOf(settings: RequirementSettings): Requirement[] {
  switch (settings.deckRequirement) {
    case 'commander': return ['commander']
    case 'decklist': return ['commander', 'decklist']
    default: return []
  }
}

/** O que falta nesta inscrição para cumprir as regras do torneio. */
export function missingRequirements(settings: RequirementSettings, entry: EntryDeck): Requirement[] {
  return requirementsOf(settings).filter(r => (r === 'commander'
    ? !entry.commander?.trim()
    : !entry.decklist?.trim() && !entry.deckUrl?.trim()))
}

const NAMES: Record<Requirement, string> = { commander: 'o comandante', decklist: 'a lista do deck (ou o link dele)' }

/** Explicação embaixo do campo obrigatório (marcado com asterisco). */
export const REQUIRED_HINTS: Record<Requirement, string> = {
  commander: 'Obrigatório neste torneio: escolha aqui ou mande uma lista com a seção “Commander”.',
  decklist: 'Obrigatória neste torneio: cole a lista aqui ou informe o link do deck acima.',
}

/** "Neste torneio, o comandante e a lista do deck (ou o link dele) são obrigatórios." */
export function requirementsSentence(list: Requirement[]): string {
  if (!list.length) return ''
  const names = list.map(r => NAMES[r])
  return `Neste torneio, ${names.join(' e ')} ${list.length > 1 ? 'são obrigatórios' : list[0] === 'commander' ? 'é obrigatório' : 'é obrigatória'}.`
}

/** "Falta o comandante, obrigatório neste torneio." */
export function missingSentence(list: Requirement[]): string {
  if (!list.length) return ''
  const names = list.map(r => (r === 'commander' ? 'o comandante' : 'a lista do deck (ou o link dele)'))
  const rule = list.length > 1 ? 'obrigatórios' : list[0] === 'commander' ? 'obrigatório' : 'obrigatória'
  return `Falta ${names.join(' e ')}, ${rule} neste torneio.`
}

/** Inscritos que não cumprem as regras (para avisar o organizador antes de parear a 1ª rodada). */
export function playersMissingRequirements<P extends EntryDeck & Pick<Player, 'droppedAfterRound'>>(settings: RequirementSettings, players: readonly P[]): { player: P; missing: Requirement[] }[] {
  return players
    .filter(p => p.droppedAfterRound === undefined)
    .map(player => ({ player, missing: missingRequirements(settings, player) }))
    .filter(x => x.missing.length)
}
