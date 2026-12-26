import type { AuthError } from '@supabase/supabase-js'
import { useState, type SubmitEvent } from 'react'
import { supabase } from './lib/supabase.ts'
import { Icon } from './Icon.tsx'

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
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Too many attempts. Wait a while, then try again.'
  }
  return error.status ? 'Something went wrong on our side. Try again in a moment.' : 'We can’t reach the server. Check your connection and try again.'
}

export function Auth() {
  const [mode, setMode] = useState<'sign-up' | 'sign-in'>('sign-up')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const joining = mode === 'sign-up'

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
    // The name reaches the profiles table through the create_profile trigger.
    const { data, error } = joining
      ? await supabase.auth.signUp({ email, password, options: { data: { name: field('name').trim() } } })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)

    if (error) setError(explain(error))
    else if (!data.session) setSentTo(email) // "Confirm email" is on in Supabase
    // Otherwise they're signed in, and App switches to the home screen.
  }

  return (
    <main className="auth">
      <header>
        <p className="brand"><span className="marked">Vocabulary</span> Builder</p>
        <h1>Words from your lessons, practised until they stick.</h1>
      </header>

      {sentTo ? (
        <section className="panel">
          <h2>Check your email</h2>
          <p role="status">We sent a link to <strong>{sentTo}</strong>. Open it to finish creating your account.</p>
          <p>Nothing there? Look in your spam folder. If you already have an account with this email, sign in instead.</p>
          <button type="button" onClick={() => switchTo('sign-in')}>Go to sign in</button>
        </section>
      ) : (
        <form className="panel" onSubmit={submit}>
          <h2>{joining ? 'Create an account' : 'Sign in'}</h2>
          {joining && (
            <label>
              Your name
              <input name="name" autoComplete="name" required maxLength={60} pattern=".*\S.*" title="Enter your name" />
              <small>Your teacher or students will see this.</small>
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} required minLength={joining ? 8 : undefined} />
            {joining && <small>At least 8 characters.</small>}
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy}><Icon name={joining ? 'plus' : 'next'} />{joining ? 'Create account' : 'Sign in'}</button>
          <p>
            {joining ? 'Already have an account?' : 'New here?'}{' '}
            <button type="button" className="link" onClick={() => switchTo(joining ? 'sign-in' : 'sign-up')}>
              {joining ? 'Sign in' : 'Create an account'}
            </button>
          </p>
        </form>
      )}
    </main>
  )
}
