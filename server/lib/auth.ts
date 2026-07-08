import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Server-side only. The service role key never touches the client.
// Created lazily so the server boots cleanly before the team keys land.
let admin: SupabaseClient | null = null

function getAdmin(): SupabaseClient | null {
  if (admin) return admin
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return admin
}

/**
 * Resolve the Supabase user id from an Authorization: Bearer header value.
 * Returns null when the request is not authenticated.
 * Every route that touches user data must call this and filter every
 * query by the returned id.
 */
export async function requireUserId(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader?.startsWith('Bearer ')) return null
  const client = getAdmin()
  if (!client) return null
  const { data, error } = await client.auth.getUser(authHeader.slice('Bearer '.length))
  if (error) return null
  return data.user?.id ?? null
}
