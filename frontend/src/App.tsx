import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { Auth } from './Auth.tsx'
import { Home } from './Home.tsx'
import { supabase } from './lib/supabase.ts'

export default function App() {
  // undefined until we know whether someone is already signed in
  const [session, setSession] = useState<Session | null>()

  useEffect(() => {
    // Fires once at the start, then on every sign-in and sign-out, including in other tabs.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setSession(session))
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return null
  return session ? <Home key={session.user.id} userId={session.user.id} /> : <Auth />
}
