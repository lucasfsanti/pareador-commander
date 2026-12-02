import { describe, expect, it } from 'vitest'
import {
  cardKey, commanderLabel, DEFAULT_FOCUS, focusFromFaces, identityGradient, joinCommanders, layoutArts, mergeIdentity,
  orderCommanders, placeArt, splitCommanders,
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

describe('focusFromFaces', () => {
  it('escolhe o rosto mais confiável/maior e mira nos olhos', () => {
    const f = focusFromFaces([
      { x: 100, y: 100, width: 40, height: 40, score: 0.94 },
      { x: 300, y: 200, width: 30, height: 70, score: 0.26 },
    ], 600, 400)
    expect(f).toEqual({ fx: 120 / 600, fy: (100 + 18) / 400, source: 'face' })
  })

  it('ignora detecções fracas', () => {
    expect(focusFromFaces([{ x: 1, y: 1, width: 10, height: 10, score: 0.1 }], 600, 400)).toBeUndefined()
  })
})

describe('layout da arte', () => {
  const art = { iw: 626, ih: 457, focus: DEFAULT_FOCUS }

  it('a imagem sempre cobre a região', () => {
    for (const fx of [0, 0.2, 0.5, 0.9, 1]) {
      const img = placeArt({ ...art, focus: { fx, fy: 0.3, source: 'face' } }, 800, 72, 600)
      expect(img.left).toBeLessThanOrEqual(0)
      expect(img.top).toBeLessThanOrEqual(0)
      expect(img.left + img.width).toBeGreaterThanOrEqual(800 - 1e-6)
      expect(img.top + img.height).toBeGreaterThanOrEqual(72 - 1e-6)
    }
  })

  it('leva o foco para o meio da faixa visível quando há espaço', () => {
    const img = placeArt({ ...art, focus: { fx: 0.6, fy: 0.4, source: 'face' } }, 400, 64, 300)
    expect(img.left + 0.6 * img.width).toBeCloseTo(300, 0)
  })

  it('uma arte cobre tudo; duas dividem no meio com transição', () => {
    expect(layoutArts([art], 800, 72, 200).regions).toEqual([expect.objectContaining({ left: 0, width: 800 })])
    const duo = layoutArts([art, art], 800, 72, 200)
    expect(duo.blend).toBe(160)
    expect(duo.regions.map(r => [r.left, r.width])).toEqual([[0, 480], [320, 480]])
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
