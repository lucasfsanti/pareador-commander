import { describe, expect, it, vi } from 'vitest'
import { checkLoginRequest, handleCreateLogin, type CreateLoginDeps } from '../supabase/functions/_shared/criar-login'

function deps(over: Partial<CreateLoginDeps> = {}): CreateLoginDeps {
  return {
    isOrganizer: vi.fn(async () => true),
    createUser: vi.fn(async () => ({ userId: 'u1' })),
    linkPlayer: vi.fn(async () => 'p1'),
    deleteUser: vi.fn(async () => {}),
    password: 'senha-temp',
    ...over,
  }
}

const post = (body: unknown, auth = 'Bearer tok') =>
  new Request('https://x/criar-login', { method: 'POST', headers: { 'Authorization': auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

describe('criar login de jogador novo', () => {
  it('confere nome e e-mail', () => {
    expect(checkLoginRequest({ name: '  Zeca ', email: ' Zeca@X.com ' })).toEqual({ name: 'Zeca', email: 'zeca@x.com' })
    expect(checkLoginRequest({ name: ' ', email: 'z@x.com' })).toEqual({ error: 'Informe o nome do jogador.' })
    expect(checkLoginRequest({ name: 'Zeca', email: 'zeca' })).toEqual({ error: 'Informe um e-mail válido.' })
  })

  it('organizador: cria a conta, liga o jogador e devolve a senha', async () => {
    const d = deps()
    const res = await handleCreateLogin(post({ name: 'Zeca', email: 'Zeca@x.com' }), d)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ playerId: 'p1', name: 'Zeca', email: 'zeca@x.com', password: 'senha-temp' })
    expect(d.createUser).toHaveBeenCalledWith('zeca@x.com', 'senha-temp', 'Zeca')
    expect(d.linkPlayer).toHaveBeenCalledWith('u1', 'Zeca', 'zeca@x.com')
  })

  it('quem não é organizador (ou sem login) não cria', async () => {
    const d = deps({ isOrganizer: vi.fn(async () => false) })
    expect((await handleCreateLogin(post({ name: 'Zeca', email: 'z@x.com' }), d)).status).toBe(403)
    expect((await handleCreateLogin(post({ name: 'Zeca', email: 'z@x.com' }, ''), deps())).status).toBe(403)
    expect(d.createUser).not.toHaveBeenCalled()
  })

  it('e-mail que já tem login: avisa para buscar o jogador', async () => {
    const res = await handleCreateLogin(post({ name: 'Zeca', email: 'z@x.com' }), deps({ createUser: vi.fn(async () => 'exists' as const) }))
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe('z@x.com já tem login: busque o jogador pelo e-mail.')
  })

  it('se o cadastro do jogador falhar, desfaz a conta', async () => {
    const d = deps({ linkPlayer: vi.fn(async () => { throw new Error('banco fora') }) })
    const res = await handleCreateLogin(post({ name: 'Zeca', email: 'z@x.com' }), d)
    expect(res.status).toBe(502)
    expect(d.deleteUser).toHaveBeenCalledWith('u1')
  })

  it('sem o secret da senha temporária, não cria', async () => {
    const d = deps({ password: undefined })
    const res = await handleCreateLogin(post({ name: 'Zeca', email: 'z@x.com' }), d)
    expect(res.status).toBe(503)
    expect(d.createUser).not.toHaveBeenCalled()
  })

  it('pedido inválido e CORS', async () => {
    expect((await handleCreateLogin(post({ name: '', email: 'z@x.com' }), deps())).status).toBe(400)
    expect((await handleCreateLogin(new Request('https://x', { method: 'OPTIONS' }), deps())).headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect((await handleCreateLogin(new Request('https://x', { method: 'GET' }), deps())).status).toBe(405)
  })
})
