/**
 * Senha redefinida pelo organizador (Edge Function `redefinir-senha`). O
 * organizador escolhe um jogador que tem conta no site; a função troca a senha
 * dele pela senha de redefinição (a mesma para todos, decidida pelo Lucas,
 * guardada no secret `SENHA_REDEFINIDA` e não no código, que é público) e liga
 * a troca obrigatória (`must_change_password` na conta): no próximo acesso o
 * site pede uma senha nova antes de tudo. A senha volta só para o organizador,
 * que a passa ao jogador. Nenhum e-mail é enviado.
 *
 * Contas de organizador ficam de fora: com uma senha conhecida, um organizador
 * poderia entrar na conta de outro.
 *
 * Sem dependências: o Deno importa com a extensão `.ts` e o Nuxt pelo alias
 * `~~/supabase/...`. O que fala com o Supabase fica em `redefinir-senha/index.ts`.
 */

export interface ResetPasswordRequest {
  playerId?: unknown
}

export interface ResetPasswordBody {
  name?: string
  email?: string
  /** Senha de redefinição, para o organizador passar ao jogador. */
  password?: string
  error?: string
}

/** A conta ligada ao cadastro do jogador (pela `account_for_password_reset`). */
export interface PlayerAccount {
  /** `null`: o jogador não tem conta no site. */
  userId: string | null
  name: string
  email: string | null
  /** A conta é de organizador. */
  organizer: boolean
}

export interface ResetPasswordDeps {
  /** Quem pediu (pelo token do pedido) é organizador. */
  isOrganizer: (authorization: string) => Promise<boolean>
  /** A conta do jogador, perguntada ao banco com o token de quem pediu; `null` se o jogador não existe. */
  findAccount: (authorization: string, playerId: string) => Promise<PlayerAccount | null>
  /** Troca a senha da conta e liga a troca obrigatória. */
  resetPassword: (userId: string, password: string) => Promise<void>
  /** Senha de redefinição (secret `SENHA_REDEFINIDA`); sem ela, a função não redefine. */
  password: string | undefined
  log?: (message: string) => void
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

/** A Edge Function inteira: recebe `{ playerId }` por POST e responde em JSON. */
export async function handleResetPassword(req: Request, deps: ResetPasswordDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const json = (status: number, body: ResetPasswordBody) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' })

  const authorization = req.headers.get('Authorization') ?? ''
  try {
    if (!authorization || !(await deps.isOrganizer(authorization))) return json(403, { error: 'Só organizadores redefinem senhas.' })
  }
  catch (e) {
    deps.log?.(`conferindo organizador: ${(e as Error).message}`)
    return json(502, { error: 'Não deu para conferir sua conta agora. Tente de novo.' })
  }

  let request: ResetPasswordRequest = {}
  try {
    request = await req.json()
  }
  catch {
    return json(400, { error: 'Pedido inválido.' })
  }
  const playerId = typeof request.playerId === 'string' ? request.playerId.trim() : ''
  if (!UUID.test(playerId)) return json(400, { error: 'Escolha um jogador cadastrado no site.' })

  const password = deps.password?.trim()
  if (!password) {
    deps.log?.('secret SENHA_REDEFINIDA não cadastrado')
    return json(503, { error: 'A redefinição de senha ainda não está ativa (falta a senha de redefinição no Supabase).' })
  }

  let account: PlayerAccount | null
  try {
    account = await deps.findAccount(authorization, playerId)
  }
  catch (e) {
    deps.log?.(`buscando a conta: ${(e as Error).message}`)
    return json(502, { error: 'Não deu para redefinir a senha agora. Tente de novo.' })
  }
  if (!account) return json(404, { error: 'Jogador não encontrado.' })
  if (!account.userId) return json(409, { error: `${account.name} ainda não tem login no site. Crie o login pelo seletor de jogadores.` })
  if (account.organizer) return json(403, { error: `${account.name} é organizador: a senha de organizadores não é redefinida por aqui.` })

  try {
    await deps.resetPassword(account.userId, password)
  }
  catch (e) {
    deps.log?.(`trocando a senha: ${(e as Error).message}`)
    return json(502, { error: 'Não deu para redefinir a senha agora. Tente de novo.' })
  }
  return json(200, { name: account.name, email: account.email ?? undefined, password })
}
