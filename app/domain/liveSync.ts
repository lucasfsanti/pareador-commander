/**
 * Atualização ao vivo dos torneios (Supabase Realtime, canal Broadcast).
 *
 * O banco avisa, num canal por torneio, que algo mudou (migração
 * `sincronizacao_ao_vivo`): o torneio foi salvo, alguém se inscreveu ou um
 * jogador lançou um resultado. O aviso não traz dados, só a tabela: quem
 * recebe busca de novo pelos caminhos de sempre, que respeitam a RLS.
 *
 * A busca periódica continua como rede de segurança: rápida enquanto o aviso
 * ao vivo não está ligado (sem a migração, sem internet, canal recusado) e
 * espaçada quando está.
 */

/** Nome do evento enviado pelo banco. */
export const LIVE_EVENT = 'mudou'

/** Tabelas que geram aviso. */
export const LIVE_TABLES = ['tournaments', 'registrations', 'result_reports'] as const
export type LiveTable = typeof LIVE_TABLES[number]

/** Busca periódica sem o aviso ao vivo. */
export const POLL_FALLBACK_MS = 10_000
/** Busca periódica com o aviso ao vivo ligado (só para o caso de algum aviso se perder). */
export const POLL_LIVE_MS = 60_000
/** Avisos que chegam juntos (ex.: vários lançamentos apagados de uma vez) viram uma busca só. */
export const COALESCE_MS = 400

/** Canal de um torneio. */
export function liveTopic(tournamentId: string): string {
  return `torneio:${tournamentId}`
}

/** A tabela citada no aviso, se for uma das conhecidas (o canal é público: o resto é ignorado). */
export function liveTable(payload: unknown): LiveTable | undefined {
  const table = payload && typeof payload === 'object' ? (payload as { table?: unknown }).table : undefined
  return LIVE_TABLES.find(t => t === table)
}

/** Intervalo da busca periódica. */
export function pollInterval(live: boolean): number {
  return live ? POLL_LIVE_MS : POLL_FALLBACK_MS
}

/** Já passou o tempo da próxima busca periódica. */
export function pollDue(lastAt: number, now: number, live: boolean): boolean {
  return now - lastAt >= pollInterval(live)
}

/**
 * Junta avisos em rajada: `push` guarda a tabela e, `waitMs` depois do
 * primeiro aviso, chama `run` uma vez com todas as tabelas que chegaram.
 */
export function coalesce(run: (tables: Set<LiveTable>) => void, waitMs = COALESCE_MS) {
  let tables = new Set<LiveTable>()
  let timer: ReturnType<typeof setTimeout> | undefined
  return {
    push(table: LiveTable) {
      tables.add(table)
      if (timer) return
      timer = setTimeout(() => {
        const batch = tables
        tables = new Set()
        timer = undefined
        run(batch)
      }, waitMs)
    },
    cancel() {
      clearTimeout(timer)
      timer = undefined
      tables = new Set()
    },
  }
}
