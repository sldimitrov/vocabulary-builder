import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Entry, type SearchHit, type WordPage } from './api.ts';
import { LEVELS, Loading, Marked, POS, Speak, errorText, useApp, useLoad, useSave } from './shared.tsx';

type Page = { total: number; words: Entry[] };
const CHANGED = 'dictionary-changed';

export function Dictionary() {
  const { me, languages, openWord } = useApp();
  const save = useSave();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('alpha');
  const [page, setPage] = useState<Page | null>(null);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ticket = ++latest.current;
    setError(null);
    try {
      const params = new URLSearchParams({ q: query, status, sort });
      const [mine, found] = await Promise.all([
        api.get<Page>(`dictionary?${params}`),
        query.trim() ? api.get<SearchHit[]>(`search?${new URLSearchParams({ q: query })}`) : [],
      ]);
      if (ticket !== latest.current) return; // a newer search has started
      setPage(mine);
      setHits(found.filter((h) => !h.status));
    } catch (e) {
      if (ticket === latest.current) setError(errorText(e));
    }
  }, [query, status, sort]);

  useEffect(() => {
    const timer = setTimeout(load, query ? 180 : 0);
    window.addEventListener(CHANGED, load);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CHANGED, load);
    };
  }, [load, query]);

  const more = async () => {
    const ticket = latest.current;
    try {
      const next = await api.get<Page>(`dictionary?${new URLSearchParams({ q: query, status, sort, offset: String(page!.words.length) })}`);
      if (ticket === latest.current) setPage({ total: next.total, words: [...page!.words, ...next.words] });
    } catch (e) {
      setError(errorText(e));
    }
  };

  const groups = new Map<string, Entry[]>();
  for (const word of page?.words ?? []) {
    const letter = sort === 'alpha' ? word.lemma[0]!.normalize('NFD')[0]!.toUpperCase() : '';
    groups.set(letter, [...(groups.get(letter) ?? []), word]);
  }
  const language = languages.find((l) => l.code === me.learning)?.name;

  return (
    <main className="dictionary">
      <header>
        <h1>My dictionary</h1>
        <p className="lede"><strong>{me.stats.known.toLocaleString()}</strong> known, <strong>{me.stats.learning.toLocaleString()}</strong> learning. The marker grows as a word sticks.</p>
      </header>
      <div className="filters">
        <label className="grow"><span className="sr">Search</span>
          <input type="search" placeholder={`Find or add any ${language} word`} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label><span className="sr">Show</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All words</option><option value="known">Known</option><option value="learning">Learning</option>
          </select>
        </label>
        <label><span className="sr">Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="alpha">A to Z</option><option value="recent">Newest first</option>
          </select>
        </label>
      </div>

      {error && <Loading error={error} retry={load} />}
      {!page && !error && <Loading />}
      {page && page.total === 0 && (
        <div className="empty">
          <p>{query ? `“${query}” isn’t in your dictionary.` : status ? 'No words here yet.' : 'Your dictionary is empty. Learn a few words, or search for one to add.'}</p>
          {!query && !status && <a className="button primary" href="#/learn">Learn 5 new words</a>}
        </div>
      )}
      {[...groups].map(([letter, words]) => (
        <section key={letter} className="letter">
          {letter && <h2>{letter}</h2>}
          <ul className="entries">
            {words.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => openWord(w.id)}>
                  <span className="lemma" lang={me.learning}><Marked amount={w.mastery}>{w.lemma}</Marked></span>
                  <span className="pos">{POS[w.pos]}</span>
                  <span className="gloss">{w.gloss}</span>
                  <span className="tag">{w.status === 'known' ? 'Known' : 'Learning'}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {page && page.words.length < page.total && (
        <button type="button" onClick={more}>Show more ({(page.total - page.words.length).toLocaleString()} left)</button>
      )}

      {hits.length > 0 && (
        <section className="add">
          <h2>Add to your dictionary</h2>
          <ul className="entries">
            {hits.map((h) => (
              <li key={h.id} className="split">
                <button type="button" onClick={() => openWord(h.id)}>
                  <span className="lemma" lang={me.learning}>{h.lemma}</span>
                  <span className="pos">{POS[h.pos]}</span>
                  <span className="gloss">{h.gloss}</span>
                  <span className="tag">{h.level ? LEVELS[h.level - 1] : 'Rare'}</span>
                </button>
                <button type="button" aria-label={`Add ${h.lemma}, ${POS[h.pos]}`} onClick={async () => { if (await save.card(h.id, 'learning')) void load(); }}>Add</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function when(dueAt: number): string {
  const days = Math.round((dueAt - Date.now()) / 86_400_000);
  return dueAt <= Date.now() ? 'due now' : days < 1 ? 'next review today' : `next review in ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function WordDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { me, languages, openWord, notify, refresh } = useApp();
  const { data: word, error, reload } = useLoad<WordPage>(`word?${new URLSearchParams({ id })}`);
  const save = useSave();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);

  const changed = () => {
    window.dispatchEvent(new Event(CHANGED));
    void refresh();
    reload();
  };
  const set = async (status: 'learning' | 'known') => {
    if (await save.card(id, status)) changed();
  };
  const remove = async () => {
    try {
      await api.delete('card', { wordId: id });
      changed();
    } catch (e) {
      notify(errorText(e));
    }
  };
  const nativeName = languages.find((l) => l.code === me.native)?.name;
  const list = (label: string, words: { id: string; lemma: string }[], linked = true) =>
    words.length > 0 && (
      <div><dt>{label}</dt><dd>
        {words.map((w, i) => (
          <span key={w.id}>{i > 0 && ', '}{linked ? <button type="button" className="link" lang={me.learning} onClick={() => openWord(w.id)}>{w.lemma}</button> : w.lemma}</span>
        ))}
      </dd></div>
    );

  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()} aria-label="Word">
      <div className="sheet">
        <button type="button" className="link close" onClick={() => dialog.current?.close()}>Close</button>
        {!word ? <Loading error={error} retry={reload} /> : (
          <>
            <h2 className="headword" lang={me.learning}><Marked amount={word.card?.mastery ?? 0}>{word.lemma}</Marked> <Speak text={word.lemma} /></h2>
            <p className="pos">
              {POS[word.pos]}, {word.level ? `about ${LEVELS[word.level - 1]}` : 'rare'}
              {word.card && `, ${word.card.status}, ${when(word.card.dueAt)}`}
            </p>
            <ol className="senses">
              {word.senses.map((s, i) => (
                <li key={i}>
                  <p className="gloss">{s.gloss}</p>
                  {s.examples.slice(0, 2).map((e) => <p key={e} className="example">“{e}”</p>)}
                  <dl className="links">
                    {list(nativeName ?? 'Translation', s.translations, false)}
                    {list('Same meaning', s.synonyms)}
                    {list('Close in meaning', s.similar)}
                    {list('Opposite', s.antonyms)}
                  </dl>
                </li>
              ))}
            </ol>
            {word.moreSenses > 0 && <p className="note">And {word.moreSenses} rarer {word.moreSenses === 1 ? 'meaning' : 'meanings'}.</p>}
            <div className="actions sticky">
              {!word.card && <button type="button" className="primary" onClick={() => set('learning')}>Add to dictionary</button>}
              {word.card?.status !== 'known' && <button type="button" onClick={() => set('known')}>I know this word</button>}
              {word.card?.status === 'known' && <button type="button" onClick={() => set('learning')}>Practise it again</button>}
              {word.card && <button type="button" className="link danger" onClick={remove}>Remove from dictionary</button>}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
