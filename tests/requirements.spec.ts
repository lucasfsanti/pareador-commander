import { describe, expect, it } from 'vitest'
import { missingRequirements, missingSentence, playersMissingRequirements, requirementsOf, requirementsSentence } from '../app/domain/requirements'
import { normalizeSettings } from '../app/domain/settings'

describe('comandante e lista obrigatórios na inscrição', () => {
  it('três níveis: Livre, Comandante e Lista (lista e comandante)', () => {
    expect(requirementsOf({ deckRequirement: 'none' })).toEqual([])
    expect(requirementsOf({ deckRequirement: 'commander' })).toEqual(['commander'])
    expect(requirementsOf({ deckRequirement: 'decklist' })).toEqual(['commander', 'decklist'])
  })

  it('backups antigos e torneios novos: nada é obrigatório', () => {
    const s = normalizeSettings({ name: 'Liga' })
    expect(requirementsOf(s)).toEqual([])
    expect(missingRequirements(s, {})).toEqual([])
  })

  it('confere o comandante e a lista (o link do deck vale como lista)', () => {
    const both = { deckRequirement: 'decklist' as const }
    expect(missingRequirements(both, {})).toEqual(['commander', 'decklist'])
    expect(missingRequirements(both, { commander: '  ', decklist: ' ' })).toEqual(['commander', 'decklist'])
    expect(missingRequirements(both, { commander: 'Kinnan, Bonder Prodigy' })).toEqual(['decklist'])
    expect(missingRequirements(both, { commander: 'Kinnan, Bonder Prodigy', deckUrl: 'https://moxfield.com/decks/abc' })).toEqual([])
    // "Lista" também exige o comandante (escolhido ou lido da lista).
    expect(missingRequirements(both, { decklist: '1 Sol Ring' })).toEqual(['commander'])
    expect(missingRequirements({ deckRequirement: 'commander' }, { decklist: '1 Sol Ring' })).toEqual(['commander'])
    expect(missingRequirements({ deckRequirement: 'commander' }, { commander: 'Kinnan, Bonder Prodigy' })).toEqual([])
    expect(missingRequirements({ deckRequirement: 'none' }, {})).toEqual([])
  })

  it('frases para o jogador e para o organizador', () => {
    expect(requirementsSentence(['commander'])).toBe('Neste torneio, o comandante é obrigatório.')
    expect(requirementsSentence(['decklist'])).toBe('Neste torneio, a lista do deck (ou o link dele) é obrigatória.')
    expect(requirementsSentence(['commander', 'decklist'])).toBe('Neste torneio, o comandante e a lista do deck (ou o link dele) são obrigatórios.')
    expect(missingSentence(['decklist'])).toBe('Falta a lista do deck (ou o link dele), obrigatória neste torneio.')
    expect(missingSentence([])).toBe('')
  })

  it('lista quem não cumpre as regras, sem contar quem saiu', () => {
    const players = [
      { name: 'Ana', commander: 'Kinnan', decklist: '1 Sol Ring' },
      { name: 'Bia', commander: 'Atraxa' },
      { name: 'Caio', droppedAfterRound: 0 },
    ]
    const missing = playersMissingRequirements({ deckRequirement: 'decklist' }, players)
    expect(missing.map(m => [m.player.name, m.missing])).toEqual([['Bia', ['decklist']]])
  })
})
