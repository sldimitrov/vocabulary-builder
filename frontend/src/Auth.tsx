import type { AuthError } from '@supabase/supabase-js'
import { useEffect, useState, type SubmitEvent } from 'react'
import { currentLanguage, t, tx } from './lib/i18n.ts'
import { openedLink, supabase } from './lib/supabase.ts'
import { Icon } from './Icon.tsx'
import { LanguageSwitch } from './LanguageSwitch.tsx'
import { Logo } from './Logo.tsx'
import { RoleStep } from './RoleChoice.tsx'

/** Supabase's own messages are written for developers. */
function explain(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials':
      return t('That email and password don’t match. Check both and try again.')
    case 'email_not_confirmed':
      return t('Confirm your email first. Open the link we sent you, then sign in.')
    case 'user_already_exists':
    case 'email_exists':
      return t('There’s already an account with this email. Sign in instead.')
    case 'email_address_invalid':
      return t('That email address doesn’t look right.')
    case 'weak_password':
      return t('That password is too easy to guess. Try a longer one.')
    case 'same_password':
      return t('That’s already your password. Choose a different one.')
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return t('Too many attempts. Wait a while, then try again.')
  }
  return error.status ? t('Something went wrong on our side. Try again in a moment.') : t('We can’t reach the server. Check your connection and try again.')
}

/** The welcome page can choose for them: /sign-up?as=teacher. */
function roleFromAddress(): boolean | null {
  const as = new URLSearchParams(window.location.search).get('as')
  return as === 'teacher' ? true : as === 'student' ? false : null
}

const TITLES = { 'sign-up': 'Create an account', 'sign-in': 'Sign in', forgot: 'Forgot your password?' } as const

export function Auth() {
  const [mode, setMode] = useState<keyof typeof TITLES>(window.location.pathname === '/sign-up' ? 'sign-up' : 'sign-in')
  const [isTeacher, setIsTeacher] = useState(roleFromAddress)
  const [error, setError] = useState(openedLink.failed ? t('That link has expired or was already used. Sign in, or ask for a new password.') : null)
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const joining = mode === 'sign-up'
  const forgot = mode === 'forgot'

  // Otherwise reloading the page would bring the message about the old link back.
  useEffect(() => {
    if (openedLink.failed) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  const switchTo = (next: typeof mode) => {
    setMode(next)
    setError(null)
    setSentTo(null)
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '')
    const email = field('email').trim()
    const password = field('password')

    setBusy(true)
    setError(null)
    if (forgot) {
      // Supabase doesn't say whether the account exists. The link in the email opens NewPassword, below.
      const { error } = await supabase.auth.resetPasswordForEmail(email)
      setBusy(false)
      if (error) setError(explain(error))
      else setSentTo(email)
      return
    }
    // The name, role and language reach the profiles table through the create_profile trigger.
    const { data, error } = joining
      ? await supabase.auth.signUp({ email, password, options: { data: { name: field('name').trim(), is_teacher: isTeacher === true, language: currentLanguage() } } })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)

    if (error) setError(explain(error))
    else if (!data.session) setSentTo(email) // "Confirm email" is on in Supabase
    // Otherwise they're signed in, and App switches to the home screen.
  }

  const other = (
    <p>
      {joining ? t('Already have an account?') : forgot ? t('Remembered it?') : t('New here?')}{' '}
      <button type="button" className="link" onClick={() => switchTo(mode === 'sign-in' ? 'sign-up' : 'sign-in')}>
        {mode === 'sign-in' ? t('Create an account') : t('Sign in')}
      </button>
    </p>
  )

  return (
    <main className="auth">
      <header>
        <div className="auth-top"><a href="/"><Logo /></a><LanguageSwitch /></div>
        <p className="tagline">{t('Words from your lessons, practised until they stick.')}</p>
      </header>

      {sentTo ? (
        <section className="panel">
          <h1>{t('Check your email')}</h1>
          {forgot ? (
            <>
              <p role="status">{tx('If {email} has an account, we sent it a link. Open it to choose a new password.', { email: <strong>{sentTo}</strong> })}</p>
              <p>{t('Nothing there? Look in your spam folder, and check that you typed the email you signed up with.')}</p>
            </>
          ) : (
            <>
              <p role="status">{tx('We sent a link to {email}. Open it to finish creating your account.', { email: <strong>{sentTo}</strong> })}</p>
              <p>{t('Nothing there? Look in your spam folder. If you already have an account with this email, sign in instead.')}</p>
            </>
          )}
          <button type="button" onClick={() => switchTo('sign-in')}>{t('Go to sign in')}</button>
        </section>
      ) : joining && isTeacher === null ? (
        <section className="panel">
          <h1>{t(TITLES[mode])}</h1>
          <p>{t('How will you use Staywords?')}</p>
          <RoleStep onPick={setIsTeacher} />
          {other}
        </section>
      ) : (
        <form className="panel" onSubmit={submit}>
          <h1>{t(TITLES[mode])}</h1>
          {forgot && <p>{t('Enter your email, and we’ll send you a link to choose a new one.')}</p>}
          {joining && <p>{t(isTeacher ? 'As a teacher.' : 'As a student.')} <button type="button" className="link" onClick={() => setIsTeacher(null)}>{t('Change')}</button></p>}
          {joining && (
            <label>
              {t('Your name')}
              <input name="name" autoComplete="name" autoFocus required maxLength={60} pattern=".*\S.*" title={t('Enter your name')} />
              <small>{isTeacher ? t('Your students will see this.') : t('Your teacher will see this.')}</small>
            </label>
          )}
          <label>
            {t('Email')}
            <input name="email" type="email" autoComplete="email" required />
          </label>
          {!forgot && (
            <label>
              {t('Password')}
              <input name="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} required minLength={joining ? 8 : undefined} />
              {joining && <small>{t('At least 8 characters.')}</small>}
            </label>
          )}
          {mode === 'sign-in' && <div><button type="button" className="link" onClick={() => switchTo('forgot')}>{t('Forgot your password?')}</button></div>}
          {/* In a new tab, so the form stays filled in. */}
          {joining && <p><small>{tx('For people aged 16 or over. Our {notice} says what we keep and who sees it.', { notice: <a href="/privacy" target="_blank">{t('privacy notice')}</a> })}</small></p>}
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy}><Icon name={joining ? 'plus' : 'next'} />{joining ? t('Create account') : forgot ? t('Send link') : t('Sign in')}</button>
          {other}
        </form>
      )}
    </main>
  )
}

/** Where the link in a password email leads. The link has already signed them in. */
export function NewPassword({ email, onDone }: { email: string; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password'))
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setBusy(false)
      setError(explain(error))
      return
    }
    await supabase.auth.signOut({ scope: 'others' }) // whoever knew the old password is out
    onDone()
  }

  return (
    <main className="auth">
      <header>
        <Logo />
        <h1>{t('Choose a new password')}</h1>
      </header>
      <form className="panel" onSubmit={submit}>
        <p>{tx('For {email}. You’ll be signed out on your other devices.', { email: <strong>{email}</strong> })}</p>
        {/* So password managers know which account to update. */}
        <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
        <label>
          {t('New password')}
          <input name="password" type="password" autoComplete="new-password" required minLength={8} autoFocus />
          <small>{t('At least 8 characters.')}</small>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}><Icon name="check" />{t('Save password')}</button>
      </form>
    </main>
  )
}
