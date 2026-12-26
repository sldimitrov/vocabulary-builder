import { useState, type FormEvent } from 'react';
import { api } from './api.ts';
import { LEVELS, LanguageOptions, errorText, useApp } from './shared.tsx';

export function Settings() {
  const { me, languages, refresh, signedOut, notify } = useApp();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = async (values: Record<string, unknown>) => {
    try {
      await api.patch('me', values);
      await refresh();
      notify('Saved');
    } catch (e) {
      notify(errorText(e));
    }
  };
  const signOut = async () => {
    try {
      await api.post('logout');
      signedOut();
    } catch (e) {
      notify(errorText(e));
    }
  };
  const remove = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    try {
      await api.post('delete-account', Object.fromEntries(new FormData(event.currentTarget)));
      signedOut();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <main className="settings">
      <h1>Settings</h1>
      <section className="panel">
        <label>
          Learning
          <select value={me.learning} onChange={(e) => change({ learning: e.target.value })}><LanguageOptions languages={languages} /></select>
          <small>Each language keeps its own dictionary and level.</small>
        </label>
        <label>
          Show translations in
          <select value={me.native ?? ''} onChange={(e) => change({ native: e.target.value || null })}>
            <option value="">No translations</option>
            <LanguageOptions languages={languages} />
          </select>
        </label>
        <label>
          Level for new words
          <select value={me.level ?? 1} onChange={(e) => change({ level: Number(e.target.value) })}>
            {LEVELS.map((l, i) => <option key={l} value={i + 1}>{l}</option>)}
          </select>
          <small>Estimated from how often words appear in film subtitles. <a href="#/placement">Check my level again</a></small>
        </label>
        <label>
          Daily goal
          <select value={me.dailyGoal} onChange={(e) => change({ dailyGoal: Number(e.target.value) })}>
            {[50, 100, 200, 400].map((n) => <option key={n} value={n}>{n} XP, about {n / 10} answers</option>)}
          </select>
        </label>
      </section>

      <section>
        <h2>Account</h2>
        <p>Signed in as <strong>{me.username}</strong>.</p>
        <div className="actions">
          <button type="button" onClick={signOut}>Sign out</button>
          {!deleting && <button type="button" className="link danger" onClick={() => setDeleting(true)}>Delete account</button>}
        </div>
        {deleting && (
          <form className="panel" onSubmit={remove}>
            <p>This deletes your account, dictionary and progress for good.</p>
            <label>Password<input name="password" type="password" autoComplete="current-password" required autoFocus /></label>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="actions">
              <button type="submit" className="danger">Delete my account</button>
              <button type="button" onClick={() => setDeleting(false)}>Keep it</button>
            </div>
          </form>
        )}
      </section>

      <section className="credits">
        <h2>Word data</h2>
        <p>
          WordNet 3.0 © Princeton University. Open Multilingual Wordnet: Multilingual Central Repository (Spanish), WOLF (French),
          MultiWordNet (Italian), OpenWordnet-PT (Portuguese), BulTreeBank WordNet (Bulgarian). Word frequencies: FrequencyWords by
          Hermit Dave, from OpenSubtitles, CC BY-SA 4.0.
        </p>
      </section>
    </main>
  );
}
