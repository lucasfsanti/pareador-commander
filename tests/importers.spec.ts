import { describe, expect, it } from 'vitest'
import { eventLinkConsoleScript } from '../app/domain/eventlinkSnippet'
import { parseEventLinkExport, parsePlayerList } from '../app/domain/importers'

describe('parsePlayerList', () => {
  it('CSV com cabeçalho em português e ;', () => {
    const csv = 'Nome;E-mail;Comandante\n"Silva, Ana";ana@x.com;Kinnan\nBruno;;Tymna/Kraum'
    expect(parsePlayerList(csv)).toEqual([
      { name: 'Silva, Ana', email: 'ana@x.com', commander: 'Kinnan', source: 'csv' },
      { name: 'Bruno', email: undefined, commander: 'Tymna/Kraum', source: 'csv' },
    ])
  })

  it('cabeçalho First Name / Last Name (export Spicerack/Melee)', () => {
    const csv = 'First Name,Last Name,Wizards Account Email\nAna,Silva,ana@x.com'
    expect(parsePlayerList(csv)).toEqual([{ name: 'Ana Silva', email: 'ana@x.com', commander: undefined, source: 'csv' }])
  })

  it('lista simples, uma pessoa por linha', () => {
    const text = 'Ana Silva <ana@x.com>\nBruno Costa\ncarla@y.com.br\n\n'
    expect(parsePlayerList(text).map(p => [p.name, p.email])).toEqual([
      ['Ana Silva', 'ana@x.com'],
      ['Bruno Costa', undefined],
      ['carla', 'carla@y.com.br'],
    ])
  })
})

describe('parseEventLinkExport', () => {
  it('lê o formato do script', () => {
    const json = JSON.stringify({
      source: 'eventlink', eventId: '123', title: 'cEDH Night', emailsAvailable: true,
      players: [
        { personaId: 'a1', firstName: 'Ana', lastName: 'Silva', displayName: 'anas', emailAddress: 'ana@x.com', status: 'REGISTERED' },
        { personaId: 'b2', firstName: null, lastName: null, displayName: 'Bruno', emailAddress: null },
      ],
    })
    const res = parseEventLinkExport(json)
    expect(res.eventId).toBe('123')
    expect(res.players).toEqual([
      { name: 'Ana Silva', email: 'ana@x.com', externalId: 'eventlink:a1', source: 'eventlink' },
      { name: 'Bruno', email: undefined, externalId: 'eventlink:b2', source: 'eventlink' },
    ])
  })

  it('aceita a resposta crua do GraphQL', () => {
    const json = JSON.stringify({ data: { event: { id: '9', title: 'X', registeredPlayers: [{ personaId: 'z', displayName: 'Zé' }] } } })
    const res = parseEventLinkExport(json)
    expect(res.players[0]!.name).toBe('Zé')
    expect(res.emailsAvailable).toBe(false)
  })

  it('erro amigável para texto inválido', () => {
    expect(() => parseEventLinkExport('nada')).toThrow(/JSON/)
  })
})

describe('eventLinkConsoleScript', () => {
  it('é JavaScript sintaticamente válido', () => {
    expect(() => new Function(eventLinkConsoleScript())).not.toThrow()
  })
})
