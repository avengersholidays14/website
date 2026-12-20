import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { authorizeSession, observeAuth, signIn as firebaseSignIn, signOutUser } from '../firebase/auth'
import { signOutSupabase } from '../supabase/auth'
import { supabase } from '../supabase/client'

/**
 * Admin authentication.
 *
 * Firebase Authentication is the only primary login system. Firestore
 * users/{uid} verifies role/active status. Supabase is only a secondary
 * Storage provider: the browser does not need a Supabase Auth session because
 * storage mutations go through /api/supabase-storage, which verifies the
 * Firebase ID token and active Admin/Staff profile on the server.
 *
 * supabaseReady is retained as an informational compatibility signal from
 * any legacy persisted Supabase session. It never gates Firebase access or
 * image operations, and a missing Supabase browser session is not an error.
 */
const AdminAuthContext = createContext(null)

export function AdminAuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [supabaseReady, setSupabaseReady] = useState(false)
  const [supabaseError] = useState(null)

  // Restore/monitor Firebase independently. Observe any legacy Supabase
  // browser session only to keep the compatibility flag accurate.
  useEffect(() => {
    let cancelled = false
    let unsubSupa = null

    if (supabase) {
      supabase.auth
        .getSession()
        .then(({ data }) => {
          if (!cancelled) setSupabaseReady(Boolean(data?.session))
        })
        .catch((error) => {
          if (!cancelled) {
            setSupabaseReady(false)
            console.warn('[SupabaseAuth] Legacy session restore unavailable:', error.message)
          }
        })

      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!cancelled) setSupabaseReady(Boolean(session))
      })
      unsubSupa = () => sub?.subscription?.unsubscribe?.()
    }

    const unsubscribe = observeAuth((firebaseUser) => {
      if (!firebaseUser) {
        setUser(null)
        setAuthReady(true)
        return
      }

      // A raw Firebase session without an authorised profile is possible only
      // through console tampering or races — verify before trusting it.
      authorizeSession(firebaseUser)
        .then(async (profile) => {
          // Testers remain Firebase-only. Clear any legacy Supabase browser
          // session so it can never be mistaken for image-write authority.
          if (profile?.role === 'tester') {
            await signOutSupabase().catch(() => {})
            setSupabaseReady(false)
          }
          setUser(profile)
        })
        .finally(() => setAuthReady(true))
    })

    return () => {
      cancelled = true
      unsubscribe()
      unsubSupa?.()
    }
  }, [])

  const login = useCallback(async (email, password) => {
    // Firebase is the sole primary login. Do not create a Supabase browser
    // session or attempt a duplicate password sign-in here; storage writes
    // are authorized server-side from the Firebase ID token.
    const profile = await firebaseSignIn(email, password)
    setUser(profile)
    return profile
  }, [])

  const logout = useCallback(async () => {
    await signOutUser()
    await signOutSupabase()
    setUser(null)
    setSupabaseReady(false)
  }, [])

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      isStaff: user?.role === 'staff',
      isTester: user?.role === 'tester',
      readOnly: user?.role === 'tester',
      role: user?.role ?? null,
      authReady,
      supabaseReady,
      supabaseError,
      login,
      logout,
    }),
    [user, authReady, supabaseReady, supabaseError, login, logout],
  )

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext)
  if (!context) throw new Error('useAdminAuth must be used inside <AdminAuthProvider>')
  return context
}
