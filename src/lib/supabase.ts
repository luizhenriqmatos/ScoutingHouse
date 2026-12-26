import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/** Explicit per-environment configuration. No fallback to production: a preview with missing credentials stays disconnected. */
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || ''
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() || ''

export const publicSupabaseConfig = { url, key }

export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null
