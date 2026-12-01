/**
 * Teste de pareamento por cenário: informe os participantes, as mesas já
 * jogadas e os resultados (por nome) e confira o pareamento da próxima
 * rodada gerado pelo app, com as configurações padrão:
 * suíço · mesas de 3 para completar · assento equilibrado · evitar
 * reencontros · vitória 5 / empate 1 / derrota 0.
 *
 * Para testar outro evento, copie o bloco `cenario` e troque os nomes, as
 * mesas e os resultados. Nomes são comparados sem acento, maiúsculas ou
 * espaços extras ("Vinicius Mello" = "Vinícius Mello ").
 */
import { describe, expect, it } from 'vitest'
import { normalizedSeat } from '../app/domain/pods'
import { formatPairing, pairNextRound, parseParticipants, type Scenario } from './support/scenario'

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

describe('cenário: 17 jogadores, rodada 1 com um empate de 4 e quatro vitórias', () => {
  it('lê os 17 participantes da lista colada', () => {
    expect(participantes).toHaveLength(17)
    expect(participantes).toContain('Rei do Crime')
    expect(participantes).toContain('lucasfsanti')
  })

  it('classificação após a rodada 1', () => {
    const { classificacao } = pairNextRound(cenario)
    const pontos = Object.fromEntries(classificacao.map(s => [s.player.name, s.points]))
    for (const n of vencedores) expect(pontos[n]).toBe(5)
    for (const n of empataram) expect(pontos[n]).toBe(1)
    expect(Object.values(pontos).filter(p => p === 0)).toHaveLength(9)
  })

  it('pareamento da rodada 2 (semente 1)', () => {
    const resultado = pairNextRound({ ...cenario, semente: 1 })
    // Entre pareamentos igualmente bons, a semente decide qual sai.
    // Se o algoritmo mudar, esta saída pode mudar; as regras do teste abaixo não.
    expect(formatPairing(resultado)).toBe([
      'Mesa 1: 1º Rei do Crime (5) | 2º Neeff (5) | 3º Vinícius Mello (5) | 4º Murilo (5)',
      'Mesa 2: 1º Cezinha (0) | 2º lucasfsanti (1) | 3º Kevin (0) | 4º countergamehouse (0)',
      'Mesa 3: 1º LIP (0) | 2º Viana (1) | 3º Kalel (0)',
      'Mesa 4: 1º LukeVil21 (0) | 2º Bruning (0) | 3º Nathan Cezar (1)',
      'Mesa 5: 1º Ruivo (0) | 2º amdrekioshark (1) | 3º Ragnar Metaleiro (0)',
    ].join('\n'))
  })

  it.each(Array.from({ length: 200 }, (_, i) => i + 1))('regras do pareamento suíço valem para qualquer sorteio (semente %i)', (semente) => {
    const { mesas, byes, tournament } = pairNextRound({ ...cenario, semente })
    const rodada1 = cenario.rodadas[0]!.mesas

    // Todos os 17 jogam, uma vez cada, em 2 mesas de 4 e 3 mesas de 3, sem byes.
    expect(byes).toEqual([])
    expect(mesas.map(m => m.length)).toEqual([4, 4, 3, 3, 3])
    expect(mesas.flat().sort()).toEqual([...participantes].sort())

    // Ninguém reencontra quem já esteve na sua mesa na rodada 1.
    for (const mesa of mesas) {
      for (const anterior of rodada1) {
        expect(mesa.filter(n => anterior.includes(n)).length, `${mesa.join(', ')} repete a mesa ${anterior.join(', ')}`).toBeLessThanOrEqual(1)
      }
    }

    // Mesa 1 = os quatro vencedores (5 pontos).
    expect([...mesas[0]!].sort()).toEqual([...vencedores].sort())

    // Quem empatou (1 ponto) fica um em cada mesa restante, com jogadores de 0 ponto.
    for (const mesa of mesas.slice(1)) {
      expect(mesa.filter(n => empataram.includes(n))).toHaveLength(1)
    }

    // Assento equilibrado: quem sentou mais para o fim na rodada 1 joga antes agora.
    const posicaoAnterior = new Map<string, number>()
    for (const mesa of rodada1) mesa.forEach((n, i) => posicaoAnterior.set(n, normalizedSeat(i, mesa.length)))
    for (const mesa of mesas) {
      const posicoes = mesa.map(n => posicaoAnterior.get(n)!)
      expect(posicoes, `ordem de assento da mesa ${mesa.join(', ')}`).toEqual([...posicoes].sort((a, b) => b - a))
    }

    expect(tournament.rounds).toHaveLength(2)
  })
})

describe('validação do cenário', () => {
  it('acusa nome que não está na lista de participantes', () => {
    const errado: Scenario = { ...cenario, rodadas: [{ ...cenario.rodadas[0]!, resultados: ['empate', 'Vinicius', 'Murilo', 'Neeff', 'Rei do Crime'] }] }
    expect(() => pairNextRound(errado)).toThrow(/“Vinicius” não está na lista/)
  })

  it('acusa jogador em duas mesas', () => {
    const mesas = cenario.rodadas[0]!.mesas.map(m => [...m])
    mesas[4]![0] = 'Murilo'
    expect(() => pairNextRound({ ...cenario, rodadas: [{ mesas, resultados: cenario.rodadas[0]!.resultados }] })).toThrow(/Murilo aparece em mais de uma mesa/)
  })

  it('acusa vencedor que não estava na mesa', () => {
    const resultados = [...cenario.rodadas[0]!.resultados]
    resultados[2] = 'Neeff'
    expect(() => pairNextRound({ ...cenario, rodadas: [{ mesas: cenario.rodadas[0]!.mesas, resultados }] })).toThrow(/fora da mesa/)
  })
})
