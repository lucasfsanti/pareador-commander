import { describe, expect, it } from 'vitest'
import { contactEmail, ilikeTerm, mergePlayerResults } from '../app/domain/playerSearch'

describe('busca de jogadores cadastrados', () => {
  it('escapa os curingas do ilike', () => {
    expect(ilikeTerm(' ana_1% ')).toBe('%ana\\_1\\%%')
  })

  it('lê o e-mail do contato como objeto ou lista', () => {
    expect(contactEmail({ email: 'a@x.com' })).toBe('a@x.com')
    expect(contactEmail([{ email: 'b@x.com' }])).toBe('b@x.com')
    expect(contactEmail(null)).toBeUndefined()
  })

  it('junta as buscas por nome e por e-mail sem repetir, com quem começa pelo termo primeiro', () => {
    const byName = [{ playerId: '1', name: 'Mariana' }, { playerId: '2', name: 'Ana Souza', email: 'ana@x.com' }]
    const byEmail = [{ playerId: '1', name: 'Mariana', email: 'mari@x.com' }, { playerId: '3', name: 'Bruno', email: 'ana.bruno@x.com' }]
    const out = mergePlayerResults('ana', [byName, byEmail])
    expect(out.map(p => p.playerId)).toEqual(['2', '3', '1'])
    expect(out.find(p => p.playerId === '1')!.email).toBe('mari@x.com')
  })

  it('tira os jogadores já escolhidos', () => {
    expect(mergePlayerResults('a', [[{ playerId: '1', name: 'Ana' }, { playerId: '2', name: 'Bia' }]], ['1']).map(p => p.playerId)).toEqual(['2'])
  })
})
