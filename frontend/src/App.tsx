import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { Auth, NewPassword } from './Auth.tsx'
import { Guide } from './Guide.tsx'
import { Credits, Privacy, PublicPage } from './Legal.tsx'
import { setLanguage, useLanguage } from './lib/i18n.ts'
import { useProfile } from './lib/queries.ts'
import { openedLink, supabase } from './lib/supabase.ts'
import { createAppRouter } from './router.tsx'
import { Loader } from './Status.tsx'
import { Welcome } from './Welcome.tsx'

/** The addresses that work without an account. */
const PUBLIC_PAGES: Record<string, typeof Privacy> = { '/guide': Guide, '/privacy': Privacy, '/credits': Credits }

export default function App() {
  // undefined until we know whether someone is already signed in
  const [session, setSession] = useState<Session | null>()
  const [resetting, setResetting] = useState(openedLink.newPassword)
  const client = useQueryClient()
  const language = useLanguage()

  useEffect(() => {
    // Fires once at the start, then on every sign-in and sign-out, including in other tabs.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') client.clear() // the next person on this device starts fresh
      setSession(session)
    })
    return () => data.subscription.unsubscribe()
  }, [client])

  if (session === undefined) return <Loader />
  if (!session) {
    const page = PUBLIC_PAGES[window.location.pathname]
    if (page) return <PublicPage page={page} />
    // A link from an email that didn't work leads to / as well, and Auth explains it.
    return window.location.pathname === '/' && !openedLink.failed ? <Welcome /> : <Auth />
  }
  if (resetting) return <NewPassword email={session.user.email ?? ''} onDone={() => setResetting(false)} />
  // The router keeps its screens as they are, so a new language starts it again.
  return <Pages key={language} userId={session.user.id} />
}

function Pages({ userId }: { userId: string }) {
  const router = useMemo(() => createAppRouter(userId), [userId])
  // The device remembers a language too, but the person's own choice wins.
  const saved = useProfile(userId).data?.language
  useEffect(() => {
    if (saved) setLanguage(saved)
  }, [saved])
  return <RouterProvider router={router} />
}
