import { describe, expect, it, vi } from 'vitest'
import { handleResetPassword, type PlayerAccount, type ResetPasswordDeps } from '../supabase/functions/_shared/redefinir-senha'

const PLAYER = '11111111-2222-3333-4444-555555555555'
const account = (over: Partial<PlayerAccount> = {}): PlayerAccount => ({ userId: 'u1', name: 'Zeca', email: 'zeca@x.com', organizer: false, ...over })

function deps(over: Partial<ResetPasswordDeps> = {}): ResetPasswordDeps {
  return {
    isOrganizer: vi.fn(async () => true),
    findAccount: vi.fn(async () => account()),
    resetPassword: vi.fn(async () => {}),
    password: 'senha-redef',
    ...over,
  }
}

const post = (body: unknown, auth = 'Bearer tok') =>
  new Request('https://x/redefinir-senha', { method: 'POST', headers: { 'Authorization': auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

describe('organizador redefine a senha de um jogador', () => {
  it('troca a senha, liga a troca obrigatória e devolve a senha', async () => {
    const d = deps()
    const res = await handleResetPassword(post({ playerId: PLAYER }), d)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ name: 'Zeca', email: 'zeca@x.com', password: 'senha-redef' })
    expect(d.findAccount).toHaveBeenCalledWith('Bearer tok', PLAYER)
    expect(d.resetPassword).toHaveBeenCalledWith('u1', 'senha-redef')
  })

  it('quem não é organizador (ou sem login) não redefine', async () => {
    const d = deps({ isOrganizer: vi.fn(async () => false) })
    expect((await handleResetPassword(post({ playerId: PLAYER }), d)).status).toBe(403)
    expect((await handleResetPassword(post({ playerId: PLAYER }, ''), deps())).status).toBe(403)
    expect(d.resetPassword).not.toHaveBeenCalled()
  })

  it('conta de organizador fica de fora', async () => {
    const d = deps({ findAccount: vi.fn(async () => account({ organizer: true })) })
    const res = await handleResetPassword(post({ playerId: PLAYER }), d)
    expect(res.status).toBe(403)
    expect((await res.json()).error).toMatch(/organizador/)
    expect(d.resetPassword).not.toHaveBeenCalled()
  })

  it('jogador sem login ou inexistente', async () => {
    const semConta = await handleResetPassword(post({ playerId: PLAYER }), deps({ findAccount: vi.fn(async () => account({ userId: null })) }))
    expect(semConta.status).toBe(409)
    expect((await semConta.json()).error).toBe('Zeca ainda não tem login no site. Crie o login pelo seletor de jogadores.')
    expect((await handleResetPassword(post({ playerId: PLAYER }), deps({ findAccount: vi.fn(async () => null) }))).status).toBe(404)
  })

  it('pedido sem id de jogador válido', async () => {
    const d = deps()
    expect((await handleResetPassword(post({ playerId: 'abc' }), d)).status).toBe(400)
    expect((await handleResetPassword(post({}), d)).status).toBe(400)
    expect(d.findAccount).not.toHaveBeenCalled()
  })

  it('sem o secret da senha de redefinição, não redefine', async () => {
    const d = deps({ password: '  ' })
    const res = await handleResetPassword(post({ playerId: PLAYER }), d)
    expect(res.status).toBe(503)
    expect(d.resetPassword).not.toHaveBeenCalled()
  })

  it('falha na troca: avisa para tentar de novo', async () => {
    const log = vi.fn()
    const res = await handleResetPassword(post({ playerId: PLAYER }), deps({ resetPassword: vi.fn(async () => { throw new Error('fora') }), log }))
    expect(res.status).toBe(502)
    expect(log).toHaveBeenCalledWith('trocando a senha: fora')
  })

  it('responde ao preflight do navegador', async () => {
    const res = await handleResetPassword(new Request('https://x/redefinir-senha', { method: 'OPTIONS' }), deps())
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })
})
