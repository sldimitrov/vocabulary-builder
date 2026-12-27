import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { Icon } from './Icon.tsx'
import { Logo } from './Logo.tsx'
import { t } from './lib/i18n.ts'

const PAGES = [
  { to: '/', icon: 'home', name: 'Home' },
  { to: '/my-words', icon: 'bookmark', name: 'My words' },
  { to: '/dictionary', icon: 'book', name: 'Dictionary' },
  { to: '/profile', icon: 'person', name: 'Profile' },
] as const

export function Layout() {
  // Practice and games have their own bar, with a way out.
  const playing = useLocation({ select: ({ pathname }) => /^\/(practice|games)(\/|$)/.test(pathname) })
  if (playing) return <Outlet />

  return (
    <>
      <header className="top">
        <Link to="/"><Logo /></Link>
        {/* On a phone this is the bar at the bottom of the screen. */}
        <nav aria-label={t('Main')}>
          {PAGES.map((page) => (
            <Link key={page.to} to={page.to}><Icon name={page.icon} size={22} />{t(page.name)}</Link>
          ))}
        </nav>
      </header>
      <Outlet />
    </>
  )
}
