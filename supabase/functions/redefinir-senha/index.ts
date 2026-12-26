// Edge Function do Supabase: o organizador redefine a senha de um jogador que já
// tem conta. A senha nova é a senha de redefinição, um secret (nunca no código,
// que é público):
//   supabase secrets set SENHA_REDEFINIDA='…'
// Sem ele, a função responde que a redefinição ainda não está ativa. A conta fica
// marcada para trocar a senha no próximo acesso (a mesma marca do "Criar login").
// Nenhum e-mail é enviado. Só organizadores (confere `is_organizer` com o token
// de quem pede), e contas de organizador ficam de fora.
// Publicar (a função confere o token ela mesma, pelo is_organizer):
//   supabase functions deploy redefinir-senha --no-verify-jwt
// Veja docs/SUPABASE.md.
import { MUST_CHANGE_PASSWORD } from '../_shared/criar-login.ts'
import { handleResetPassword } from '../_shared/redefinir-senha.ts'

const url = Deno.env.get('SUPABASE_URL')!
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const password = Deno.env.get('SENHA_REDEFINIDA')?.trim()

async function ok(res: Response): Promise<Response> {
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`)
  return res
}

/** Chama uma função do banco com o token de quem pediu (o banco confere se é organizador). */
async function rpc(authorization: string, name: string, body: unknown): Promise<unknown> {
  const res = await ok(await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { 'apikey': anonKey, 'Authorization': authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5_000),
  }))
  return await res.json()
}

Deno.serve(req => handleResetPassword(req, {
  async isOrganizer(authorization) {
    return (await rpc(authorization, 'is_organizer', {})) === true
  },

  async findAccount(authorization, playerId) {
    const rows = await rpc(authorization, 'account_for_password_reset', { pid: playerId }) as
      { user_id: string | null, name: string, email: string | null, organizer: boolean }[]
    const row = rows[0]
    return row ? { userId: row.user_id, name: row.name, email: row.email, organizer: row.organizer } : null
  },

  async resetPassword(userId, newPassword) {
    // A API de contas junta o user_metadata novo com o que já existe (o nome continua).
    await ok(await fetch(`${url}/auth/v1/admin/users/${userId}`, {
      method: 'PUT',
      headers: { 'apikey': serviceKey, 'Authorization': `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPassword, user_metadata: { [MUST_CHANGE_PASSWORD]: true } }),
      signal: AbortSignal.timeout(8_000),
    }))
  },

  password,
  log: message => console.error(`redefinir-senha: ${message}`),
}))
