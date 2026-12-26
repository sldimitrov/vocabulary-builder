import { useState } from 'react';
import { api, type Rewards } from './api.ts';
import { LEVELS, Loading, Marked, errorText, go, useApp, useLoad } from './shared.tsx';

type Offered = { words: { id: string; lemma: string; level: number }[] };

export function Placement() {
  const { me, languages, refresh, celebrate, notify } = useApp();
  const { data, error, reload } = useLoad<Offered>('placement');
  const [known, setKnown] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const language = languages.find((l) => l.code === me.learning)?.name;

  const toggle = (id: string) =>
    setKnown((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const finish = async (save: () => Promise<number>) => {
    setBusy(true);
    try {
      const level = await save();
      await refresh();
      notify(`You're starting at ${LEVELS[level - 1]}. You can change it in Settings.`);
      go('/');
    } catch (e) {
      notify(errorText(e));
      setBusy(false);
    }
  };

  return (
    <main className="placement">
      <h1>Which {language} words do you know?</h1>
      <p className="lede">Mark each word you could explain to a friend. They get harder as you go, so stop when nothing looks familiar.</p>
      {!data ? <Loading error={error} retry={reload} /> : (
        <>
          <div className="chips">
            {data.words.map((w) => (
              <button key={w.id} type="button" lang={me.learning} aria-pressed={known.has(w.id)} onClick={() => toggle(w.id)}>
                {known.has(w.id) ? <Marked draw>{w.lemma}</Marked> : w.lemma}
              </button>
            ))}
          </div>
          <div className="actions sticky">
            <button type="button" className="primary" disabled={busy || known.size === 0} onClick={() => finish(async () => {
              const r = await api.post<Rewards & { level: number }>('placement', { shown: data.words.map((w) => w.id), known: [...known] });
              celebrate(r);
              return r.level;
            })}>
              {known.size ? `Save ${known.size} ${known.size === 1 ? 'word' : 'words'} and start` : 'Mark the words you know'}
            </button>
            <button type="button" className="link" disabled={busy} onClick={() => finish(async () => {
              await api.patch('me', { level: 1 });
              return 1;
            })}>
              I’m a beginner
            </button>
          </div>
        </>
      )}
    </main>
  );
}
