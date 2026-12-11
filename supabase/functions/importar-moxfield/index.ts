// Edge Function do Supabase: importa a lista de um deck do Moxfield pelo link e
// devolve no formato MTG Arena. Só aceita links de deck do Moxfield.
//
// O Moxfield só aceita pedidos de servidores com o user-agent que ele fornece,
// guardado como segredo da função (nunca no código, que é público, nem nos logs):
//   supabase secrets set MOXFIELD_USER_AGENT='…'
// Sem o segredo, a função responde que a importação ainda não está ativa.
// Limite do Moxfield: 1 pedido por segundo, contando todas as instâncias. A
// função espera a vez pelo limite guardado no banco e devolve do cache as
// listas buscadas há menos de 5 minutos.
// Publicar sem exigir login (o site chama com a chave pública):
//   supabase functions deploy importar-moxfield --no-verify-jwt
// Veja docs/SUPABASE.md.
import { handleImportRequest } from '../_shared/importar-deck.ts'
import { MOXFIELD_INTERVAL_MS, MOXFIELD_MAX_WAIT_MS, moxfieldSource } from '../_shared/moxfield.ts'
import { supabaseCache, supabaseThrottle } from '../_shared/supabase-store.ts'

const url = Deno.env.get('SUPABASE_URL')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const source = moxfieldSource(Deno.env.get('MOXFIELD_USER_AGENT'))
const cache = supabaseCache(url, serviceKey)
const throttle = supabaseThrottle(url, serviceKey, 'moxfield', MOXFIELD_INTERVAL_MS, MOXFIELD_MAX_WAIT_MS)

Deno.serve(req => handleImportRequest(req, source, {
  fetch,
  cache,
  throttle,
  log: message => console.error(`importar-moxfield: ${message}`),
}))
