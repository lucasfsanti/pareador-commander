/**
 * Testes de pareamento por cenário: informe as mesas já jogadas e os
 * resultados (por nome) e confira o pareamento da próxima rodada gerado
 * pelo app, com as configurações padrão:
 * suíço · mesas de 3 para completar · assento equilibrado · evitar
 * reencontros · vitória 5 / empate 1 / derrota 0.
 *
 * Para testar outro evento, copie um bloco `describe` e troque as mesas e
 * os resultados. `participantes` é opcional: sem ele, os inscritos são os
 * nomes das mesas. Nomes são comparados sem acento, maiúsculas ou espaços
 * extras ("Vinicius Mello" = "Vinícius Mello ").
 */
import { describe, expect, it } from 'vitest'
import { compareLevels, normalizedSeat } from '../app/domain/pods'
import { pairDownLimit } from '../app/domain/settings'
import { formatPairing, pairNextRound, parseParticipants, type NextPairing, type Scenario } from './support/scenario'

const SEMENTES = Array.from({ length: 200 }, (_, i) => i + 1)

/** Os jogadores dados aparecem em mesas cada vez mais baixas conforme pioram na classificação. */
function espalhadosEmOrdem(resultado: NextPairing, nomes: string[]): boolean {
  const posicao = new Map(resultado.classificacao.map((s, i) => [s.player.name, i]))
  const mesaDe = (nome: string) => resultado.mesas.findIndex(m => m.includes(nome))
  const ordem = [...nomes].sort((a, b) => posicao.get(a)! - posicao.get(b)!)
  return ordem.every((nome, i) => i === 0 || mesaDe(nome) >= mesaDe(ordem[i - 1]!))
}

/** Regras que todo pareamento suíço do app precisa cumprir. */
function verificarRegrasGerais(cenario: Scenario, resultado: NextPairing) {
  const { mesas, byes, classificacao } = resultado
  const jogadas = cenario.rodadas.flatMap(r => r.mesas)
  const todos = classificacao.map(s => s.player.name)

  // Todos jogam uma única vez.
  expect([...mesas.flat(), ...byes].sort()).toEqual([...todos].sort())

  // Ninguém reencontra quem já esteve na sua mesa.
  for (const mesa of mesas) {
    for (const anterior of jogadas) {
      expect(mesa.filter(n => anterior.includes(n)).length, `${mesa.join(', ')} repete ${anterior.join(', ')}`).toBeLessThanOrEqual(1)
    }
  }

  // Mesas de 4 antes das de 3, e cada mesa com jogadores pelo menos tão bons
  // quanto os da seguinte (comparando do melhor para o pior de cada mesa).
  const pontos = new Map(classificacao.map(s => [s.player.name, s.points]))
  const tamanhos = mesas.map(m => m.length)
  expect(tamanhos).toEqual([...tamanhos].sort((a, b) => b - a))
  const nivel = (mesa: string[]) => mesa.map(n => pontos.get(n)!).sort((a, b) => b - a)
  for (let i = 1; i < mesas.length; i++) expect(compareLevels(nivel(mesas[i - 1]!), nivel(mesas[i]!))).toBeLessThanOrEqual(0)
  // Pair-down dentro do limite: ninguém fica numa mesa abaixo de alguém com mais
  // de `pairDownLimit` pontos a menos (padrão do 5/1/0: 6).
  const limite = pairDownLimit(resultado.tournament.settings)
  mesas.forEach((mesa, i) => {
    for (const acima of mesas.slice(0, i).flat()) {
      for (const n of mesa) expect(pontos.get(n)! - pontos.get(acima)!, `${n} abaixo de ${acima}`).toBeLessThanOrEqual(limite)
    }
  })

  // Assento equilibrado (com base na última rodada): quem sentou mais para o fim joga antes.
  const ultima = cenario.rodadas[cenario.rodadas.length - 1]!.mesas
  const posicaoAnterior = new Map<string, number>()
  for (const mesa of ultima) mesa.forEach((n, i) => posicaoAnterior.set(n, normalizedSeat(i, mesa.length)))
  if (cenario.rodadas.length === 1) {
    for (const mesa of mesas) {
      const posicoes = mesa.map(n => posicaoAnterior.get(n)!)
      expect(posicoes, `ordem de assento da mesa ${mesa.join(', ')}`).toEqual([...posicoes].sort((a, b) => b - a))
    }
  }
}

describe('cenário 1: 17 jogadores, rodada 1 com um empate de 4 e quatro vitórias', () => {
  // Lista como foi colada (com a numeração e espaços sobrando).
  const participantes = parseParticipants(`
1 Murilo
2 countergamehouse
3 Rei do Crime
4 Ragnar Metaleiro
5 Vinícius Mello
6 Kevin
7 LukeVil21
8 LIP
9 Neeff
10 Nathan Cezar
11 Viana
12 amdrekioshark
12 lucasfsanti
13 Kalel
14 Bruning
15 Cezinha
16 Ruivo
`)

  const cenario: Scenario = {
    participantes,
    rodadas: [
      {
        // Cada mesa em ordem de assento.
        mesas: [
          ['Nathan Cezar', 'lucasfsanti', 'Viana', 'amdrekioshark'],
          ['countergamehouse', 'Vinícius Mello', 'Bruning', 'Ruivo'],
          ['Murilo', 'Ragnar Metaleiro', 'Cezinha'],
          ['Kevin', 'Neeff', 'LIP'],
          ['Kalel', 'Rei do Crime', 'LukeVil21'],
        ],
        resultados: [
          'empate', // Mesa 1: todos empataram
          'Vinicius Mello', // Mesa 2
          'Murilo', // Mesa 3
          'Neeff', // Mesa 4
          'Rei do Crime', // Mesa 5
        ],
      },
    ],
  }

  const vencedores = ['Vinícius Mello', 'Murilo', 'Neeff', 'Rei do Crime']
  const empataram = ['Nathan Cezar', 'lucasfsanti', 'Viana', 'amdrekioshark']

  it('lê os 17 participantes da lista colada', () => {
    expect(participantes).toHaveLength(17)
    expect(participantes).toContain('Rei do Crime')
  })

  it('classificação após a rodada 1', () => {
    const pontos = Object.fromEntries(pairNextRound(cenario).classificacao.map(s => [s.player.name, s.points]))
    for (const n of vencedores) expect(pontos[n]).toBe(5)
    for (const n of empataram) expect(pontos[n]).toBe(1)
    expect(Object.values(pontos).filter(p => p === 0)).toHaveLength(9)
  })

  it('pareamento da rodada 2 (semente 1)', () => {
    // A semente sorteia os desempates exatos e a ordem de assento entre empatados.
    // Se o algoritmo mudar, esta saída pode mudar; as regras do teste abaixo não.
    expect(formatPairing(pairNextRound({ ...cenario, semente: 1 }))).toBe([
      'Mesa 1: 1º Neeff (5) | 2º Rei do Crime (5) | 3º Vinícius Mello (5) | 4º Murilo (5)',
      'Mesa 2: 1º Cezinha (0) | 2º lucasfsanti (1) | 3º Kalel (0) | 4º Kevin (0)',
      'Mesa 3: 1º LukeVil21 (0) | 2º Viana (1) | 3º countergamehouse (0)',
      'Mesa 4: 1º LIP (0) | 2º amdrekioshark (1) | 3º Bruning (0)',
      'Mesa 5: 1º Ruivo (0) | 2º Ragnar Metaleiro (0) | 3º Nathan Cezar (1)',
    ].join('\n'))
  })

  it('limite de pair-down das regras do torneio vale no pareamento (limite 0: ninguém desce)', () => {
    const regras = { pairing: { method: 'swiss' as const, incompletePods: 'threes' as const, seating: 'balanced' as const, avoidRematches: true, maxPairDownGap: 0 } }
    const { mesas } = pairNextRound({ ...cenario, regras, semente: 1 })
    // Sem poder ficar abaixo de quem tem 0 ponto, os quatro de 1 ponto repetem a mesa 2.
    expect([...mesas[1]!].sort()).toEqual([...empataram].sort())
  })

  it.each(SEMENTES)('regras do suíço valem para qualquer sorteio (semente %i)', (semente) => {
    const resultado = pairNextRound({ ...cenario, semente })
    verificarRegrasGerais(cenario, resultado)
    const { mesas, byes } = resultado

    // 2 mesas de 4 e 3 mesas de 3, sem byes.
    expect(byes).toEqual([])
    expect(mesas.map(m => m.length)).toEqual([4, 4, 3, 3, 3])
    // Mesa 1 = os quatro vencedores (5 pontos).
    expect([...mesas[0]!].sort()).toEqual([...vencedores].sort())
    // Quem empatou (1 ponto) fica um em cada mesa restante, com jogadores de 0 ponto,
    // na ordem dos desempates: o mais bem classificado na mesa 2, o pior na última.
    for (const mesa of mesas.slice(1)) expect(mesa.filter(n => empataram.includes(n))).toHaveLength(1)
    expect(espalhadosEmOrdem(resultado, empataram)).toBe(true)
  })
})

describe('cenário 2: 16 jogadores, rodada 1 com três vitórias e um empate de 4', () => {
  const cenario: Scenario = {
    rodadas: [
      {
        // Cada mesa em ordem de assento.
        mesas: [
          ['GDamian', 'Rei do Crime', 'Kalel', 'countergamehouse'],
          ['MarDog06', 'Nathan Cezar', 'Bruning', 'Ragnar Metaleiro'],
          ['lucasfsanti', 'LukeVil21', 'Salsichão', 'Tuka Mu'],
          ['LIP', 'Vinícius Mello', 'Cezinha', 'Viana'],
        ],
        resultados: [
          'countergamehouse', // Mesa 1
          'Bruning', // Mesa 2
          'empate', // Mesa 3
          'Vinícius Mello', // Mesa 4
        ],
      },
    ],
  }

  const vencedores = ['countergamehouse', 'Bruning', 'Vinícius Mello']
  const empataram = ['lucasfsanti', 'LukeVil21', 'Salsichão', 'Tuka Mu']

  it('classificação após a rodada 1', () => {
    const { classificacao } = pairNextRound(cenario)
    expect(classificacao).toHaveLength(16)
    expect(classificacao.slice(0, 3).map(s => s.player.name).sort()).toEqual([...vencedores].sort())
    expect(classificacao.slice(3, 7).map(s => s.player.name).sort()).toEqual([...empataram].sort())
    expect(classificacao.slice(7).every(s => s.points === 0)).toBe(true)
  })

  it('pareamento da rodada 2 (semente 1)', () => {
    expect(formatPairing(pairNextRound({ ...cenario, semente: 1 }))).toBe(SAIDA_CENARIO_2)
  })

  it.each(SEMENTES)('regras do suíço valem para qualquer sorteio (semente %i)', (semente) => {
    const resultado = pairNextRound({ ...cenario, semente })
    verificarRegrasGerais(cenario, resultado)
    const { mesas, byes, classificacao } = resultado

    // 16 jogadores = 4 mesas de 4.
    expect(byes).toEqual([])
    expect(mesas.map(m => m.length)).toEqual([4, 4, 4, 4])

    // Mesa 1: os três vencedores + quem sobe do grupo de 1 ponto,
    // que é o melhor colocado entre os empatados (o 4º da classificação).
    expect(mesas[0]!.filter(n => vencedores.includes(n))).toHaveLength(3)
    expect(mesas[0]).toContain(classificacao[3]!.player.name)

    // Os outros três empatados (todos da mesma mesa na rodada 1) ficam um em
    // cada mesa restante, com três jogadores de 0 ponto, um de cada mesa
    // da rodada 1 (GDamian/Rei/Kalel · MarDog06/Nathan/Ragnar · LIP/Cezinha/Viana).
    for (const mesa of mesas.slice(1)) {
      expect(mesa.filter(n => empataram.includes(n))).toHaveLength(1)
      expect(mesa.filter(n => !empataram.includes(n) && !vencedores.includes(n))).toHaveLength(3)
    }
    // Espalhados na ordem dos desempates (o melhor dos três na mesa 2).
    expect(espalhadosEmOrdem(resultado, empataram.filter(n => !mesas[0]!.includes(n)))).toBe(true)
  })
})

describe('cenário 3: 7 jogadores, mesa de 4 e mesa de 3 na rodada 1', () => {
  // Os dois vencedores têm de jogar na mesa de 4 (mesa de cima); a mesa de 3
  // fica para os últimos colocados.
  const cenario: Scenario = {
    participantes: ['Ana', 'Bia', 'Caio', 'Davi', 'Edu', 'Fabi', 'Gui'],
    rodadas: [
      {
        mesas: [['Ana', 'Bia', 'Caio', 'Davi'], ['Edu', 'Fabi', 'Gui']],
        resultados: ['Ana', 'Edu'],
      },
    ],
  }

  for (const semente of [1, 2, 3, 4, 5, 6, 7, 8]) {
    it(`vencedores na mesa de 4 e mesa de 3 por último (semente ${semente})`, () => {
      const { mesas } = pairNextRound({ ...cenario, semente })
      expect(mesas.map(m => m.length)).toEqual([4, 3])
      // Mesa 1 = mesa de cima: os dois vencedores (5 pts) estão nela.
      expect(mesas[0]).toEqual(expect.arrayContaining(['Ana', 'Edu']))
    })
  }
})

describe('validação do cenário', () => {
  const base: Scenario = {
    rodadas: [{ mesas: [['A', 'B', 'C', 'D'], ['E', 'F', 'G', 'H']], resultados: ['A', 'empate'] }],
  }

  it('acusa nome que não está na lista de participantes', () => {
    expect(() => pairNextRound({ ...base, participantes: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] })).toThrow(/“H” não está na lista/)
  })

  it('acusa jogador em duas mesas', () => {
    expect(() => pairNextRound({ rodadas: [{ mesas: [['A', 'B', 'C', 'D'], ['E', 'F', 'G', 'A']], resultados: ['A', 'E'] }] })).toThrow(/A aparece em mais de uma mesa/)
  })

  it('acusa vencedor que não estava na mesa', () => {
    expect(() => pairNextRound({ rodadas: [{ mesas: base.rodadas[0]!.mesas, resultados: ['E', 'empate'] }] })).toThrow(/fora da mesa/)
  })
})

const SAIDA_CENARIO_2 = [
  'Mesa 1: 1º countergamehouse (5) | 2º Bruning (5) | 3º Vinícius Mello (5) | 4º lucasfsanti (1)',
  'Mesa 2: 1º Salsichão (1) | 2º Nathan Cezar (0) | 3º Rei do Crime (0) | 4º LIP (0)',
  'Mesa 3: 1º Viana (0) | 2º Ragnar Metaleiro (0) | 3º Tuka Mu (1) | 4º Kalel (0)',
  'Mesa 4: 1º Cezinha (0) | 2º LukeVil21 (1) | 3º GDamian (0) | 4º MarDog06 (0)',
].join('\n')
