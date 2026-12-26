import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { Auth } from './Auth.tsx'
import { supabase } from './lib/supabase.ts'
import { createAppRouter } from './router.tsx'
import { Loader } from './Status.tsx'

export default function App() {
  // undefined until we know whether someone is already signed in
  const [session, setSession] = useState<Session | null>()
  const client = useQueryClient()

  useEffect(() => {
    // Fires once at the start, then on every sign-in and sign-out, including in other tabs.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') client.clear() // the next person on this device starts fresh
      setSession(session)
    })
    return () => data.subscription.unsubscribe()
  }, [client])

  if (session === undefined) return <Loader />
  return session ? <Pages userId={session.user.id} /> : <Auth />
}

function Pages({ userId }: { userId: string }) {
  const router = useMemo(() => createAppRouter(userId), [userId])
  return <RouterProvider router={router} />
}
