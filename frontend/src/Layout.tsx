import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { supabase } from './lib/supabase.ts'

export function Layout() {
  // Practice and games have their own bar, with a way out.
  const playing = useLocation({ select: ({ pathname }) => /^\/(practice|games)(\/|$)/.test(pathname) })
  if (playing) return <Outlet />

  return (
    <>
      <header className="top">
        <Link to="/" className="brand"><span className="marked">Vocabulary</span> Builder</Link>
        <nav aria-label="Main">
          <Link to="/">Home</Link>
          <Link to="/dictionary">Dictionary</Link>
        </nav>
        {/* 'local' keeps their other devices signed in */}
        <button type="button" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sign out</button>
      </header>
      <Outlet />
    </>
  )
}
