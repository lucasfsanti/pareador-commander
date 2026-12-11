// Edge Function do Supabase: importa a lista de um deck do Archidekt pelo link e
// devolve no formato MTG Arena. Só aceita links de deck do Archidekt.
// O Archidekt não deixa o navegador buscar o deck de outro site (CORS), por isso a busca é feita aqui.
// Publicar sem exigir login (o site chama com a chave pública):
//   supabase functions deploy importar-archidekt --no-verify-jwt
// Veja docs/SUPABASE.md.
import { archidektSource } from '../_shared/archidekt.ts'
import { handleImportRequest } from '../_shared/importar-deck.ts'
import { supabaseCache } from '../_shared/supabase-store.ts'

const cache = supabaseCache(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

Deno.serve(req => handleImportRequest(req, archidektSource, {
  fetch,
  cache,
  log: message => console.error(`importar-archidekt: ${message}`),
}))
