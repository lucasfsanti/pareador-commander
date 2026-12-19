/**
 * Login criado pelo organizador para um jogador novo (Edge Function
 * `criar-login`). O organizador informa nome e e-mail; a função cria a conta já
 * confirmada, com a senha temporária (a mesma para todos, decidida pelo Lucas,
 * guardada no secret `SENHA_TEMPORARIA` e não no código, que é público), e liga (ou cria) o cadastro do jogador
 * em `players` / `player_contacts` chamando o `ensure_profile` como o jogador,
 * como no primeiro acesso. A senha volta só para o organizador, que a passa ao jogador; no
 * primeiro acesso o site obriga a trocar (`must_change_password` na conta).
 * Nenhum e-mail é enviado.
 *
 * Sem dependências: o Deno importa com a extensão `.ts` e o Nuxt pelo alias
 * `~~/supabase/...`. O que fala com o Supabase fica em `criar-login/index.ts`.
 */

/** Marca na conta (`user_metadata`): o site pede a troca da senha antes de tudo. */
export const MUST_CHANGE_PASSWORD = 'must_change_password'

export interface CreateLoginRequest {
  name?: unknown
  email?: unknown
}

export interface CreateLoginBody {
  playerId?: string
  name?: string
  email?: string
  /** Senha temporária, para o organizador passar ao jogador. */
  password?: string
  error?: string
}

export interface CreateLoginDeps {
  /** Quem pediu (pelo token do pedido) é organizador. */
  isOrganizer: (authorization: string) => Promise<boolean>
  /** Cria a conta confirmada; `'exists'` se o e-mail já tem login. */
  createUser: (email: string, password: string, name: string) => Promise<{ userId: string } | 'exists'>
  /** Liga a conta ao cadastro do jogador com este e-mail (ou cria um); devolve o id do jogador. */
  linkPlayer: (userId: string, name: string, email: string) => Promise<string>
  /** Desfaz a conta se o cadastro do jogador falhar. */
  deleteUser: (userId: string) => Promise<void>
  /** Senha temporária de todo login novo (secret `SENHA_TEMPORARIA`); sem ela, a função não cria. */
  password: string | undefined
  log?: (message: string) => void
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Nome e e-mail limpos, ou o que há de errado com o pedido. */
export function checkLoginRequest(request: CreateLoginRequest): { name: string, email: string } | { error: string } {
  const name = typeof request.name === 'string' ? request.name.trim().slice(0, 60) : ''
  const email = typeof request.email === 'string' ? request.email.trim().toLowerCase() : ''
  if (!name) return { error: 'Informe o nome do jogador.' }
  if (!EMAIL.test(email)) return { error: 'Informe um e-mail válido.' }
  return { name, email }
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

/** A Edge Function inteira: recebe `{ name, email }` por POST e responde em JSON. */
export async function handleCreateLogin(req: Request, deps: CreateLoginDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const json = (status: number, body: CreateLoginBody) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' })

  const authorization = req.headers.get('Authorization') ?? ''
  try {
    if (!authorization || !(await deps.isOrganizer(authorization))) return json(403, { error: 'Só organizadores criam login para jogadores.' })
  }
  catch (e) {
    deps.log?.(`conferindo organizador: ${(e as Error).message}`)
    return json(502, { error: 'Não deu para conferir sua conta agora. Tente de novo.' })
  }

  let request: CreateLoginRequest = {}
  try {
    request = await req.json()
  }
  catch {
    return json(400, { error: 'Pedido inválido.' })
  }
  const checked = checkLoginRequest(request)
  if ('error' in checked) return json(400, { error: checked.error })
  const { name, email } = checked

  const password = deps.password?.trim()
  if (!password) {
    deps.log?.('secret SENHA_TEMPORARIA não cadastrado')
    return json(503, { error: 'A criação de login ainda não está ativa (falta a senha temporária no Supabase).' })
  }
  let userId: string
  try {
    const created = await deps.createUser(email, password, name)
    if (created === 'exists') return json(409, { error: `${email} já tem login: busque o jogador pelo e-mail.` })
    userId = created.userId
  }
  catch (e) {
    deps.log?.(`criando a conta: ${(e as Error).message}`)
    return json(502, { error: 'Não deu para criar o login agora. Tente de novo.' })
  }

  try {
    const playerId = await deps.linkPlayer(userId, name, email)
    return json(200, { playerId, name, email, password })
  }
  catch (e) {
    deps.log?.(`ligando o jogador: ${(e as Error).message}`)
    await deps.deleteUser(userId).catch(err => deps.log?.(`desfazendo a conta: ${(err as Error).message}`))
    return json(502, { error: 'Não deu para criar o login agora. Tente de novo.' })
  }
}
