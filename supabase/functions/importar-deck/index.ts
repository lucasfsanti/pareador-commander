// Edge Function do Supabase: busca um deck pelo link e devolve a lista no formato MTG Arena.
// O Archidekt não deixa o navegador buscar o deck de outro site (CORS), por isso a busca é feita aqui.
// Publicar sem exigir login (o site chama com a chave pública):
//   supabase functions deploy importar-deck --no-verify-jwt
// Veja docs/SUPABASE.md.
import { importDeckFromLink } from '../_shared/deckImport.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  let url: unknown
  try {
    url = (await req.json())?.url
  }
  catch {
    url = undefined
  }
  const { status, body } = await importDeckFromLink(url, fetch)
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
})
