import '@fontsource-variable/literata';
import '@fontsource-variable/onest';
import './style.css';
import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiError, api, type Language, type Me, type Rewards } from './api.ts';
import { Auth } from './auth.tsx';
import { Dictionary, WordDialog } from './dictionary.tsx';
import { Match, Sprint } from './games.tsx';
import { Home } from './home.tsx';
import { Learn, Review, Spelling } from './lessons.tsx';
import { Placement } from './placement.tsx';
import { Badges, Ceremony } from './rewards.tsx';
import { Settings } from './settings.tsx';
import { AppContext, Loading, Marked, errorText } from './shared.tsx';

const SCREENS: Record<string, () => React.JSX.Element> = {
  '': Home, learn: Learn, review: Review, sprint: Sprint, match: Match, spelling: Spelling,
  dictionary: Dictionary, badges: Badges, placement: Placement, settings: Settings,
};
const WITH_NAV = new Set(['', 'dictionary', 'badges', 'settings']);
const currentRoute = () => location.hash.replace(/^#\/?/, '');

type Toast = { id: number; title: string; detail?: string };
let toastId = 0;
type Pending = Pick<Rewards, 'unlocked' | 'rankUp'>;
const NOTHING: Pending = { unlocked: [], rankUp: null };

function App() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [route, setRoute] = useState(currentRoute);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [wordId, setWordId] = useState<string | null>(null);
  const [pending, setPending] = useState(NOTHING);
  const [holds, setHolds] = useState(0);
  const [ceremonies, setCeremonies] = useState(0);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [who, langs] = await Promise.all([
        api.get<Me>('me').catch((e: unknown) => {
          if (e instanceof ApiError && e.status === 401) return null;
          throw e;
        }),
        api.get<Language[]>('languages'),
      ]);
      setLanguages(langs);
      setMe(who);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    const onHash = () => {
      setRoute(currentRoute());
      setWordId(null);
      window.scrollTo(0, 0);
      void refresh(); // XP and due counts change while playing
    };
    void refresh();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [refresh]);

  const toast = useCallback((title: string, detail?: string) => {
    const id = ++toastId;
    setToasts((all) => [...all.slice(-2), { id, title, ...(detail ? { detail } : {}) }]);
    setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), 5000);
  }, []);
  const actions = useMemo(
    () => ({
      refresh,
      signedOut: () => {
        setMe(null);
        setPending(NOTHING);
        history.replaceState(null, '', '#/');
        setRoute('');
      },
      notify: (message: string) => toast(message),
      celebrate: ({ quests, unlocked, rankUp }: Rewards) => {
        for (const quest of quests) toast(quest.title, `Quest finished, +${quest.xp} XP`);
        if (!unlocked.length && !rankUp) return;
        setPending((before) => ({
          // A later tier of the same stamp replaces the earlier one.
          unlocked: [...before.unlocked.filter((b) => !unlocked.some((u) => u.id === b.id)), ...unlocked],
          rankUp: rankUp ?? before.rankUp,
        }));
      },
      hold: () => {
        setHolds((n) => n + 1);
        return () => setHolds((n) => n - 1);
      },
      openWord: setWordId,
    }),
    [refresh, toast],
  );

  const username = me?.username;
  useEffect(() => {
    if (!username) return;
    api.post<Rewards>('settle').then(actions.celebrate, () => undefined); // nothing lost: it's retried next time
  }, [username, actions]);

  if (error && !me) return <main className="play"><Loading error={error} retry={refresh} /></main>;
  if (me === undefined) return <main className="play"><Loading /></main>;
  if (me === null) return <Auth languages={languages} onDone={refresh} />;

  const Current = me.level === null ? Placement : (SCREENS[route] ?? Home);
  const nav = me.level !== null && (WITH_NAV.has(route) || !(route in SCREENS));
  return (
    <AppContext value={{ me, languages, ...actions }}>
      {nav && (
        <nav className="top" aria-label="Main">
          <a href="#/" className="brand"><Marked>Vocabulary</Marked> Builder</a>
          <div className="links">
            <a href="#/" aria-current={route === '' ? 'page' : undefined}>Practice</a>
            <a href="#/dictionary" aria-current={route === 'dictionary' ? 'page' : undefined}>My dictionary</a>
            <a href="#/badges" aria-current={route === 'badges' ? 'page' : undefined}>Stamps</a>
            <a href="#/settings" aria-current={route === 'settings' ? 'page' : undefined}>Settings</a>
          </div>
        </nav>
      )}
      {/* After a ceremony, menu screens reload to show the new stamps; a result screen must stay as it is. */}
      <Current key={`${route}:${me.learning}:${nav ? ceremonies : 0}`} />
      {wordId && <WordDialog key={wordId} id={wordId} onClose={() => setWordId(null)} />}
      {holds === 0 && pending !== NOTHING && <Ceremony {...pending} onClose={() => { setPending(NOTHING); setCeremonies((n) => n + 1); }} />}
      <div className="toasts" role="status">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <strong>{t.detail ? <Marked draw>{t.title}</Marked> : t.title}</strong>
            {t.detail && <span>{t.detail}</span>}
          </div>
        ))}
      </div>
    </AppContext>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
