import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null | undefined

/**
 * Cliente do Supabase, ou `null` se o site foi gerado sem
 * `NUXT_PUBLIC_SUPABASE_URL` / `NUXT_PUBLIC_SUPABASE_KEY` — aí o app funciona
 * só com o localStorage, como antes.
 */
export function useSupabase(): SupabaseClient | null {
  if (client !== undefined) return client
  const { supabaseUrl, supabaseKey } = useRuntimeConfig().public
  client = supabaseUrl && supabaseKey
    ? createClient(String(supabaseUrl), String(supabaseKey), { auth: { storageKey: 'pareador-commander:auth' } })
    : null
  return client
}
