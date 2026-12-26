import type { AuthError } from '@supabase/supabase-js'
import { useEffect, useState, type SubmitEvent } from 'react'
import { openedLink, supabase } from './lib/supabase.ts'
import { Icon } from './Icon.tsx'
import { Logo } from './Logo.tsx'
import { RoleStep } from './RoleChoice.tsx'

/** Supabase's own messages are written for developers. */
function explain(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'That email and password don’t match. Check both and try again.'
    case 'email_not_confirmed':
      return 'Confirm your email first. Open the link we sent you, then sign in.'
    case 'user_already_exists':
    case 'email_exists':
      return 'There’s already an account with this email. Sign in instead.'
    case 'email_address_invalid':
      return 'That email address doesn’t look right.'
    case 'weak_password':
      return 'That password is too easy to guess. Try a longer one.'
    case 'same_password':
      return 'That’s already your password. Choose a different one.'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Too many attempts. Wait a while, then try again.'
  }
  return error.status ? 'Something went wrong on our side. Try again in a moment.' : 'We can’t reach the server. Check your connection and try again.'
}

/** The welcome page can choose for them: /sign-up?as=teacher. */
function roleFromAddress(): boolean | null {
  const as = new URLSearchParams(window.location.search).get('as')
  return as === 'teacher' ? true : as === 'student' ? false : null
}

const TITLES = { 'sign-up': 'Create an account', 'sign-in': 'Sign in', forgot: 'Forgot your password?' }

export function Auth() {
  const [mode, setMode] = useState<keyof typeof TITLES>(window.location.pathname === '/sign-up' ? 'sign-up' : 'sign-in')
  const [isTeacher, setIsTeacher] = useState(roleFromAddress)
  const [error, setError] = useState(openedLink.failed ? 'That link has expired or was already used. Sign in, or ask for a new password.' : null)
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
    // The name and role reach the profiles table through the create_profile trigger.
    const { data, error } = joining
      ? await supabase.auth.signUp({ email, password, options: { data: { name: field('name').trim(), is_teacher: isTeacher === true } } })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)

    if (error) setError(explain(error))
    else if (!data.session) setSentTo(email) // "Confirm email" is on in Supabase
    // Otherwise they're signed in, and App switches to the home screen.
  }

  const other = (
    <p>
      {joining ? 'Already have an account?' : forgot ? 'Remembered it?' : 'New here?'}{' '}
      <button type="button" className="link" onClick={() => switchTo(mode === 'sign-in' ? 'sign-up' : 'sign-in')}>
        {mode === 'sign-in' ? 'Create an account' : 'Sign in'}
      </button>
    </p>
  )

  return (
    <main className="auth">
      <header>
        <a href="/"><Logo /></a>
        <p className="tagline">Words from your lessons, practised until they stick.</p>
      </header>

      {sentTo ? (
        <section className="panel">
          <h1>Check your email</h1>
          {forgot ? (
            <>
              <p role="status">If <strong>{sentTo}</strong> has an account, we sent it a link. Open it to choose a new password.</p>
              <p>Nothing there? Look in your spam folder, and check that you typed the email you signed up with.</p>
            </>
          ) : (
            <>
              <p role="status">We sent a link to <strong>{sentTo}</strong>. Open it to finish creating your account.</p>
              <p>Nothing there? Look in your spam folder. If you already have an account with this email, sign in instead.</p>
            </>
          )}
          <button type="button" onClick={() => switchTo('sign-in')}>Go to sign in</button>
        </section>
      ) : joining && isTeacher === null ? (
        <section className="panel">
          <h1>{TITLES[mode]}</h1>
          <p>How will you use Staywords?</p>
          <RoleStep onPick={setIsTeacher} />
          {other}
        </section>
      ) : (
        <form className="panel" onSubmit={submit}>
          <h1>{TITLES[mode]}</h1>
          {forgot && <p>Enter your email, and we’ll send you a link to choose a new one.</p>}
          {joining && <p>As a {isTeacher ? 'teacher' : 'student'}. <button type="button" className="link" onClick={() => setIsTeacher(null)}>Change</button></p>}
          {joining && (
            <label>
              Your name
              <input name="name" autoComplete="name" autoFocus required maxLength={60} pattern=".*\S.*" title="Enter your name" />
              <small>{isTeacher ? 'Your students will see this.' : 'Your teacher will see this.'}</small>
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          {!forgot && (
            <label>
              Password
              <input name="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} required minLength={joining ? 8 : undefined} />
              {joining && <small>At least 8 characters.</small>}
            </label>
          )}
          {mode === 'sign-in' && <div><button type="button" className="link" onClick={() => switchTo('forgot')}>Forgot your password?</button></div>}
          {/* In a new tab, so the form stays filled in. */}
          {joining && <p><small>For people aged 16 or over. Our <a href="/privacy" target="_blank">privacy notice</a> says what we keep and who sees it.</small></p>}
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy}><Icon name={joining ? 'plus' : 'next'} />{joining ? 'Create account' : forgot ? 'Send link' : 'Sign in'}</button>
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
        <h1>Choose a new password</h1>
      </header>
      <form className="panel" onSubmit={submit}>
        <p>For <strong>{email}</strong>. You’ll be signed out on your other devices.</p>
        {/* So password managers know which account to update. */}
        <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
        <label>
          New password
          <input name="password" type="password" autoComplete="new-password" required minLength={8} autoFocus />
          <small>At least 8 characters.</small>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}><Icon name="check" />Save password</button>
      </form>
    </main>
  )
}
