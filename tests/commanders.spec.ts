import { describe, expect, it } from 'vitest'
import {
  cardKey, commanderLabel, identityGradient, joinCommanders, mergeIdentity, orderCommanders, splitCommanders,
} from '../app/domain/commanders'

describe('splitCommanders', () => {
  it('separa parceiros e backgrounds', () => {
    expect(splitCommanders('Tymna the Weaver + Thrasios, Triton Hero')).toEqual(['Tymna the Weaver', 'Thrasios, Triton Hero'])
    expect(splitCommanders('Kraum / Tymna')).toEqual(['Kraum', 'Tymna'])
    expect(splitCommanders('Abdel Adrian & Raised by Giants')).toEqual(['Abdel Adrian', 'Raised by Giants'])
  })

  it('não quebra cartas de duas faces (“//”)', () => {
    expect(splitCommanders('Esika, God of the Tree // The Prismatic Bridge')).toEqual(['Esika, God of the Tree // The Prismatic Bridge'])
  })

  it('vazio quando não há comandante', () => {
    expect(splitCommanders(undefined)).toEqual([])
    expect(splitCommanders('  ')).toEqual([])
  })
})

describe('commanderLabel', () => {
  it('encurta parceiros e mantém o nome completo de um comandante só', () => {
    expect(commanderLabel('Rograkh, Son of Rohgahh + Silas Renn, Seeker Adept')).toBe('Rograkh + Silas Renn')
    expect(commanderLabel('Kinnan, Bonder Prodigy')).toBe('Kinnan, Bonder Prodigy')
    expect(commanderLabel(undefined)).toBe('')
  })
})

describe('cardKey', () => {
  it('ignora maiúsculas, acentos e espaços extras', () => {
    expect(cardKey('  Lim-Dûl  the Necromancer ')).toBe(cardKey('lim-dul the necromancer'))
  })
})

describe('cores', () => {
  it('une identidades na ordem WUBRG', () => {
    expect(mergeIdentity(['BW', 'GU'])).toBe('WUBG')
    expect(mergeIdentity([])).toBe('')
  })

  it('degradê: uma cor sólida, incolor quando vazio, trechos por cor', () => {
    expect(identityGradient('R')).toBe('linear-gradient(90deg, #b42318, #b42318)')
    expect(identityGradient('')).toContain('#9a9286')
    const two = identityGradient('UB')
    expect(two).toContain('#2f6fb0 15.0%')
    expect(two).toContain('#473f54 85.0%')
  })
})

describe('ordem e formato dos comandantes', () => {
  it('par em ordem alfabética, Background por último', () => {
    const tymna = { name: 'Tymna the Weaver', type_line: 'Legendary Creature — Human Cleric' }
    const thrasios = { name: 'Thrasios, Triton Hero', type_line: 'Legendary Creature — Merfolk Wizard' }
    const bg = { name: 'Agent of the Iron Throne', type_line: 'Legendary Enchantment — Background' }
    const karlach = { name: 'Karlach, Fury of Avernus', type_line: 'Legendary Creature — Tiefling Barbarian' }
    expect(joinCommanders(orderCommanders([tymna, thrasios]))).toBe('Thrasios, Triton Hero + Tymna the Weaver')
    expect(joinCommanders(orderCommanders([thrasios, tymna]))).toBe('Thrasios, Triton Hero + Tymna the Weaver')
    expect(joinCommanders(orderCommanders([bg, karlach]))).toBe('Karlach, Fury of Avernus + Agent of the Iron Throne')
    expect(joinCommanders([])).toBeUndefined()
  })
})
