import { createClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

const validUrl = !!url && /^https?:\/\/[^\s[\]]+$/.test(url)
export const supabaseConfigured = validUrl && !!key && !key.includes('[')

export const supabase = createClient(supabaseConfigured ? url! : 'http://localhost:54321', supabaseConfigured ? key! : 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
