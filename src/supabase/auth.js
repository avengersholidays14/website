import { supabase } from './client'

/**
 * Legacy Supabase browser-session cleanup only.
 *
 * Firebase is the sole Admin login system. Image mutations are authorized by
 * /api/supabase-storage using the Firebase ID token; therefore this module
 * intentionally does not sign users into Supabase Auth or create a second
 * browser password session.
 */
export async function signOutSupabase() {
  if (!supabase) return
  const { error } = await supabase.auth.signOut()
  if (error) console.warn('[SupabaseAuth] Legacy Supabase sign-out failed:', error.message)
}

export function getSupabaseSession() {
  if (!supabase) return null
  return supabase.auth.getSession()
}
