import { createClient } from '@supabase/supabase-js'

// Client-side Supabase, used for auth only. The app's data always goes
// through api/ functions, never straight from the browser to the tables.
// Null until the team keys land in .env, so the scaffold runs keyless.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase = url && anonKey ? createClient(url, anonKey) : null
