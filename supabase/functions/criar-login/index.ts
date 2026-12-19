// Edge Function do Supabase: o organizador cria o login de um jogador novo
// (nome + e-mail) e recebe a senha temporária para passar a ele. A senha
// temporária é um secret (nunca no código, que é público):
//   supabase secrets set SENHA_TEMPORARIA='…'
// Sem ele, a função responde que a criação de login ainda não está ativa. A conta
// nasce confirmada e marcada para trocar a senha no primeiro acesso; o cadastro
// do jogador já fica ligado a ela (pelo ensure_profile, entrando como o jogador). Nenhum e-mail é
// enviado. Só organizadores (confere `is_organizer` com o token de quem pede).
// Publicar (a função confere o token ela mesma, pelo is_organizer):
//   supabase functions deploy criar-login --no-verify-jwt
// Veja docs/SUPABASE.md.
import { handleCreateLogin, MUST_CHANGE_PASSWORD } from '../_shared/criar-login.ts'

const url = Deno.env.get('SUPABASE_URL')!
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const password = Deno.env.get('SENHA_TEMPORARIA')?.trim()

const admin = { 'apikey': serviceKey, 'Authorization': `Bearer ${serviceKey}`, 'Content-Type': 'application/json' }

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  return await fetch(`${url}${path}`, { ...init, headers: { ...admin, ...init.headers }, signal: AbortSignal.timeout(8_000) })
}

async function ok(res: Response): Promise<Response> {
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`)
  return res
}

Deno.serve(req => handleCreateLogin(req, {
  async isOrganizer(authorization) {
    const res = await ok(await fetch(`${url}/rest/v1/rpc/is_organizer`, {
      method: 'POST',
      headers: { 'apikey': anonKey, 'Authorization': authorization, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(5_000),
    }))
    return (await res.json()) === true
  },

  async createUser(email, password, name) {
    const res = await call('/auth/v1/admin/users', {
      method: 'POST',
      body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { name, [MUST_CHANGE_PASSWORD]: true } }),
    })
    if (res.status === 422) {
      const body = await res.json().catch(() => ({}))
      if (body.error_code === 'email_exists' || /already (been )?registered/i.test(body.msg ?? body.message ?? '')) return 'exists'
      throw new Error(`422: ${JSON.stringify(body).slice(0, 200)}`)
    }
    const user = await (await ok(res)).json()
    return { userId: user.id }
  },

  async linkPlayer(_userId, _name, email) {
    // Entra como o jogador novo e chama o ensure_profile, como no primeiro acesso:
    // o banco liga o cadastro sem conta com este e-mail (ou cria um). Assim a função
    // não precisa de permissão nas tabelas de jogadores (a service_role não tem).
    const session = await (await ok(await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'apikey': anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(8_000),
    }))).json()
    const asPlayer = { 'apikey': anonKey, 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }
    try {
      const player = await (await ok(await fetch(`${url}/rest/v1/rpc/ensure_profile`, {
        method: 'POST', headers: asPlayer, body: '{}', signal: AbortSignal.timeout(8_000),
      }))).json()
      return player.id
    }
    finally {
      // Encerra a sessão aberta aqui (o jogador entra depois, no aparelho dele).
      await fetch(`${url}/auth/v1/logout`, { method: 'POST', headers: asPlayer, signal: AbortSignal.timeout(5_000) }).catch(() => {})
    }
  },

  async deleteUser(userId) {
    await ok(await call(`/auth/v1/admin/users/${userId}`, { method: 'DELETE' }))
  },

  password,
  log: message => console.error(`criar-login: ${message}`),
}))
