import { useEffect, useRef, useState } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabase'

// Only shows "Loading…" on the very first check, or when a DIFFERENT user signs in/out.
// Supabase re-sends SIGNED_IN / TOKEN_REFRESHED every time the tab comes back into focus;
// those used to put the whole admin back into "Loading…" and rebuild every page (losing
// anything not saved yet). Now they are ignored when it's still the same admin.
export function useAdminAuth() {
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [session, setSession] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const checkedUserId = useRef(undefined)   // user id we already checked (null = signed out)

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    let cancelled = false

    async function checkProfile(currentSession) {
      const userId = currentSession?.user?.id ?? null
      if (userId === checkedUserId.current) return      // same person as before — nothing to do
      checkedUserId.current = userId

      if (!userId) {
        if (!cancelled) { setIsAdmin(false); setLoading(false) }
        return
      }
      setLoading(true)
      const { data } = await supabase
        .from('profiles')
        .select('is_admin')
        .eq('id', userId)
        .single()
      if (!cancelled && checkedUserId.current === userId) {
        setIsAdmin(!!data?.is_admin)
        setLoading(false)
      }
    }

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      if (cancelled) return
      setSession(s)
      checkProfile(s)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      if (cancelled) return
      // Keep the same session object when only the token was refreshed, so nothing re-renders.
      setSession(prev => (prev?.user?.id && prev.user.id === s?.user?.id ? prev : s))
      checkProfile(s)
    })

    return () => { cancelled = true; subscription.unsubscribe() }
  }, [])

  return { loading, session, isAdmin, isSupabaseConfigured }
}
