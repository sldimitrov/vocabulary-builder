import { useState, type FormEvent } from 'react';
import { api, type Language } from './api.ts';
import { LanguageOptions, Marked, errorText } from './shared.tsx';

export function Auth({ languages, onDone }: { languages: Language[]; onDone: () => Promise<void> }) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const joining = mode === 'register';

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {
      await api.post(mode, form);
      await onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <main className="auth">
      <section className="pitch" aria-label="About">
        <p className="brand"><Marked>Vocabulary</Marked> Builder</p>
        <div className="sample">
          <h1><Marked draw>beautiful</Marked></h1>
          <p className="pos">adjective</p>
          <p>delighting the senses or exciting intellectual or emotional admiration</p>
          <p className="chain">pretty, lovely, handsome, <Marked draw>gorgeous</Marked>, ravishing, picturesque</p>
        </div>
        <p className="lede">Learn new words in short games. Every word you master is highlighted in a dictionary of your own.</p>
      </section>

      <form onSubmit={submit} className="panel">
        <h2>{joining ? 'Create an account' : 'Sign in'}</h2>
        <label>
          Username
          <input name="username" autoComplete="username" required minLength={3} maxLength={24} autoCapitalize="none" spellCheck={false} />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} required minLength={joining ? 8 : 1} maxLength={200} />
          {joining && <small>At least 8 characters. There’s no reset by email yet, so keep it safe.</small>}
        </label>
        {joining && (
          <>
            <label>
              I want to learn
              <select name="learning" defaultValue="en"><LanguageOptions languages={languages} /></select>
            </label>
            <label>
              I already speak
              <select name="native" defaultValue="">
                <option value="">Skip translations</option>
                <LanguageOptions languages={languages} />
              </select>
            </label>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>{joining ? 'Create account' : 'Sign in'}</button>
        <p className="switch">
          {joining ? 'Already have an account?' : 'New here?'}{' '}
          <button type="button" className="link" onClick={() => { setMode(joining ? 'login' : 'register'); setError(null); }}>
            {joining ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </form>
    </main>
  );
}
