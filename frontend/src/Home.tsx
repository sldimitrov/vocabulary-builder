import { Groups } from './Groups.tsx'
import { useProfile } from './lib/queries.ts'
import { supabase } from './lib/supabase.ts'

export function Home({ userId }: { userId: string }) {
  const profile = useProfile(userId)

  return (
    <main className="home">
      <header>
        <p className="brand"><span className="marked">Vocabulary</span> Builder</p>
        {/* 'local' keeps their other devices signed in */}
        <button type="button" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sign out</button>
      </header>
      <h1>{profile.data ? `Hello, ${profile.data.name}` : 'Hello'}</h1>
      <Groups userId={userId} />
    </main>
  )
}
