import { describe, expect, it } from 'vitest'
import { parseArenaDecklist } from '../app/domain/decklist'
import { eventLinkInviteCsv } from '../app/domain/exporters'
import type { Player } from '../app/domain/types'

function fullDeck(commander = '1 Kinnan, Bonder Prodigy (IKO) 192') {
  const spells = Array.from({ length: 60 }, (_, i) => `1 Carta ${i + 1} (SET) ${i + 1}`)
  return `About\nName Kinnan Turbo\n\nCommander\n${commander}\n\nDeck\n${spells.join('\n')}\n30 Island (UND) 89\n9 Forest\n`
}

describe('parseArenaDecklist', () => {
  it('lê nome, comandante e conta 100 cartas sem avisos', () => {
    const deck = parseArenaDecklist(fullDeck())
    expect(deck.name).toBe('Kinnan Turbo')
    expect(deck.commanders).toEqual(['Kinnan, Bonder Prodigy'])
    expect(deck.mainCount).toBe(100)
    expect(deck.errors).toEqual([])
    expect(deck.warnings).toEqual([])
    expect(deck.cards[0]).toMatchObject({ quantity: 1, name: 'Kinnan, Bonder Prodigy', set: 'IKO', collectorNumber: '192', section: 'commander' })
  })

  it('aceita dois comandantes e cartas dupla-face', () => {
    const deck = parseArenaDecklist('Commander\n1 Tymna the Weaver (C16) 48\n1 Esika, God of the Tree // The Prismatic Bridge (KHM) 168\nDeck\n1 Sol Ring')
    expect(deck.commanders).toEqual(['Tymna the Weaver', 'Esika, God of the Tree'])
  })

  it('avisa sobre cópias repetidas, mas libera básicos e Relentless Rats; tamanho errado é erro', () => {
    const deck = parseArenaDecklist('Commander\n1 Najeela, the Blade-Blossom\nDeck\n2 Sol Ring\n20 Relentless Rats\n8 Seven Dwarves\n10 Mountain')
    expect(deck.warnings.some(w => w.includes('Sol Ring'))).toBe(true)
    expect(deck.warnings.some(w => w.includes('Seven Dwarves') && w.includes('máximo 7'))).toBe(true)
    expect(deck.warnings.some(w => w.includes('Relentless Rats'))).toBe(false)
    expect(deck.warnings.some(w => w.includes('Mountain'))).toBe(false)
    expect(deck.errors).toEqual(['A lista tem 41 cartas contando o(s) comandante(s); precisa ter exatamente 100 (101 com companion).'])
  })

  it('identifica o comandante isolado no fim quando não há seções', () => {
    const deck = parseArenaDecklist('1 Sol Ring\n1 Mana Crypt\n\n1 Thrasios, Triton Hero')
    expect(deck.commanders).toEqual(['Thrasios, Triton Hero'])
  })

  it('aponta linhas inválidas', () => {
    const deck = parseArenaDecklist('Commander\nKinnan sem quantidade')
    expect(deck.errors[0]).toMatch(/Linha 2/)
  })
})

describe('tamanho da lista', () => {
  const deckOf = (main: number, extra = '') =>
    `Commander\n1 Tymna the Weaver\n1 Thrasios, Triton Hero\n${extra}\nDeck\n${main - 2} Island\n`

  it('aceita exatamente 100 cartas contando os dois comandantes', () => {
    expect(parseArenaDecklist(deckOf(100)).errors).toEqual([])
  })

  it('recusa 99 e 101 sem companion', () => {
    expect(parseArenaDecklist(deckOf(99)).errors[0]).toMatch(/99 cartas.*exatamente 100/)
    expect(parseArenaDecklist(deckOf(101)).errors[0]).toMatch(/101 cartas.*exatamente 100/)
  })

  it('com companion, aceita 101 (100 + companion) e recusa o resto', () => {
    const ok = parseArenaDecklist(deckOf(100, 'Companion\n1 Jegantha, the Wellspring'))
    expect(ok.errors).toEqual([])
    expect(ok.companionCount).toBe(1)
    expect(parseArenaDecklist(deckOf(99, 'Companion\n1 Jegantha, the Wellspring')).errors[0]).toMatch(/100 cartas.*exatamente 101/)
    expect(parseArenaDecklist(deckOf(100, 'Companion\n1 Jegantha, the Wellspring\n1 Lurrus of the Dream-Den')).errors[0]).toMatch(/só pode haver um companion/)
  })

  it('sideboard não conta', () => {
    expect(parseArenaDecklist(`${deckOf(100)}\nSideboard\n5 Mountain`).errors).toEqual([])
  })

  it('texto sem nenhuma carta é recusado (para não ter lista, o campo fica em branco)', () => {
    expect(parseArenaDecklist('Commander\nDeck\n').errors[0]).toMatch(/deixe o campo em branco/)
  })
})

describe('outros formatos de exportação', () => {
  const spells = (n: number, line = (i: number) => `1 Carta ${i}`) => Array.from({ length: n }, (_, i) => line(i + 1)).join('\n')

  it('ignora marcas de foil e etched no nome (*F*, *E*)', () => {
    const deck = parseArenaDecklist(`Commander\n1 Kinnan, Bonder Prodigy (IKO) 192 *F*\n\nDeck\n${spells(97)}\n2 Sol Ring (C21) 263 *E*`)
    expect(deck.commanders).toEqual(['Kinnan, Bonder Prodigy'])
    expect(deck.cards[0]).toMatchObject({ name: 'Kinnan, Bonder Prodigy', set: 'IKO', collectorNumber: '192' })
    expect(deck.errors).toEqual([])
    expect(deck.warnings).toEqual(['2 cópias de “Sol Ring” (singleton).'])
  })

  it('Archidekt com categorias: [Commander] é o comandante e {noDeck} não conta', () => {
    const text = [
      '1x Kinnan, Bonder Prodigy (iko) 192 [Commander{top}]',
      spells(99, i => `1x Carta ${i} (c21) ${i} *F* [Ramp,Draw] ^Have,#37d67a^`),
      '1x Talvez (c21) 1 [Maybeboard{noDeck}{noPrice}]',
      '2x Reserva (c21) 2 [Sideboard{noDeck}{noPrice}]',
    ].join('\n')
    const deck = parseArenaDecklist(text)
    expect(deck.commanders).toEqual(['Kinnan, Bonder Prodigy'])
    expect(deck.mainCount).toBe(100)
    expect(deck.cards[1]!.name).toBe('Carta 1')
    expect(deck.errors).toEqual([])
    expect(deck.warnings).toEqual([])
  })

  it('TappedOut: *CMDR* indica o comandante', () => {
    const deck = parseArenaDecklist(`1x Kinnan, Bonder Prodigy *CMDR*\n${spells(99)}`)
    expect(deck.commanders).toEqual(['Kinnan, Bonder Prodigy'])
    expect(deck.errors).toEqual([])
  })

  it('reconhece outros nomes de seção, com ":" ou "(N)" no fim e "//" no começo', () => {
    for (const text of [
      `Commander (1)\n1 Kinnan\n\nMainboard (99):\n${spells(99)}\nMaybeboard (3)\n3 Talvez`,
      `Commanders\n1 Kinnan\nMain\n${spells(99)}\nMaybe\n1 Talvez\nConsidering\n1 Outra\nTokens\n3 Treasure`,
      `//Commander\n1 Kinnan\n//Main\n${spells(99)}\n// comentário`,
    ]) {
      const deck = parseArenaDecklist(text)
      expect(deck.commanders).toEqual(['Kinnan'])
      expect(deck.mainCount).toBe(100)
      expect(deck.errors).toEqual([])
    }
  })

  it('formato MTGO: sem seção Commander, o Sideboard de 1 ou 2 cartas que completa 100 é o comandante', () => {
    const one = parseArenaDecklist(`${spells(99)}\n\nSIDEBOARD:\n1 Kinnan, Bonder Prodigy`)
    expect(one.commanders).toEqual(['Kinnan, Bonder Prodigy'])
    expect(one.errors).toEqual([])
    const two = parseArenaDecklist(`${spells(98)}\n\nSideboard\n1 Tymna the Weaver\n1 Thrasios, Triton Hero`)
    expect(two.commanders).toEqual(['Tymna the Weaver', 'Thrasios, Triton Hero'])
    expect(two.errors).toEqual([])
  })

  it('formato MTGO: não vale com seção Commander, com mais de 2 cartas no Sideboard ou sem completar 100', () => {
    expect(parseArenaDecklist(`Commander\n1 Kinnan\nDeck\n${spells(98)}\nSideboard\n1 Outra`).errors[0]).toMatch(/99 cartas/)
    expect(parseArenaDecklist(`${spells(97)}\nSideboard\n1 A\n1 B\n1 C`).errors[0]).toMatch(/97 cartas/)
    expect(parseArenaDecklist(`${spells(98)}\nSideboard\n1 A`).errors[0]).toMatch(/98 cartas/)
  })

  it('quantidade 0 é erro', () => {
    expect(parseArenaDecklist(`Commander\n1 Kinnan\nDeck\n0 Sol Ring\n${spells(99)}`).errors).toEqual(['Linha 4 com quantidade 0: “0 Sol Ring”'])
  })

  it('libera Sphinx\'s Approach e os básicos em português', () => {
    const deck = parseArenaDecklist(`Commander\n1 Kinnan\nDeck\n5 Sphinx's Approach\n10 Ilha\n10 Floresta Nevada\n${spells(74)}`)
    expect(deck.errors).toEqual([])
    expect(deck.warnings).toEqual([])
  })

  it('básicos com marcas, sem acento ou com acento decomposto não são cópias repetidas', () => {
    for (const line of ['5 Plains (FDN) 272 *F*', '5x Plains (fdn) 272 [Land]', '5 Planície', '5 Planicie', '5 Planície'.normalize('NFD'), '9 Nazgul']) {
      expect(parseArenaDecklist(`Commander\n1 Kinnan\nDeck\n${line}`).warnings).toEqual([])
    }
  })
})

describe('eventLinkInviteCsv', () => {
  const players = [
    { id: '1', name: 'Ana Silva', email: 'ana@x.com', source: 'manual', seed: 0 },
    { id: '2', name: 'Silva, Bruno', source: 'manual', seed: 0 },
    { id: '3', name: 'Ana S.', email: 'ANA@x.com', source: 'manual', seed: 0 },
  ] as Player[]

  it('uma pessoa por linha na coluna A, e-mail quando houver, sem duplicatas', () => {
    expect(eventLinkInviteCsv(players)).toBe('ana@x.com\r\n"Silva, Bruno"\r\n')
  })

  it('pode exportar só nomes', () => {
    expect(eventLinkInviteCsv(players, 'name')).toBe('Ana Silva\r\n"Silva, Bruno"\r\nAna S.\r\n')
  })
})
