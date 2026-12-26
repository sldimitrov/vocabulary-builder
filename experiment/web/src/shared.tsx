import { createContext, useCallback, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ApiError, api, type Language, type Me, type Rewards, type Status } from './api.ts';

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const POS: Record<string, string> = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb' };

type AppState = {
  me: Me;
  languages: Language[];
  refresh: () => Promise<void>;
  signedOut: () => void;
  notify: (message: string) => void;
  /** Quests show at once; stamps and ranks wait until nothing is being played. */
  celebrate: (rewards: Rewards) => void;
  /** Holds back ceremonies; returns a function that lets them through again. */
  hold: () => () => void;
  openWord: (id: string) => void;
};
export const AppContext = createContext<AppState | null>(null);
export function useApp(): AppState {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp needs AppContext');
  return value;
}

export const errorText = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Try again.');

/** Loads data for a screen; `reload` fetches a fresh set. */
export function useLoad<T>(path: string): { data: T | null; error: string | null; reload: () => void } {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    setState({ data: null, error: null });
    api.get<T>(path).then(
      (data) => current && setState({ data, error: null }),
      (error) => current && setState({ data: null, error: errorText(error) }),
    );
    return () => {
      current = false;
    };
  }, [path, version]);
  return { ...state, reload: useCallback(() => setVersion((v) => v + 1), []) };
}

// Saves run one at a time, so quick answers reach the server in the order they were given.
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work);
  queue = result.catch(() => undefined);
  return result;
}
export const settled = () => queue;
/** XP earned since the current round began. */
export const tally = { xp: 0 };

/** Call in every playable screen: starts a fresh tally, and holds ceremonies back while `playing`. */
export function useRound(playing: boolean) {
  const { hold } = useApp();
  useEffect(() => { tally.xp = 0; }, []);
  useEffect(() => (playing ? hold() : undefined), [playing, hold]);
}

/** Saves in the background so play never waits, and says so if a save fails. */
export function useSave() {
  const { celebrate, notify } = useApp();
  const receive = <T extends Rewards>(rewards: T): T => {
    tally.xp += rewards.xp;
    celebrate(rewards);
    return rewards;
  };
  return {
    finish: (correct: number, total: number) =>
      void inOrder(() => api.post<Rewards>('finish', { correct, total }).then(receive)).catch(() => notify("That round wasn't saved.")),
    answer: (wordId: string, kind: string, correct: boolean) =>
      void inOrder(() => api.post<Rewards>('answer', { wordId, kind, correct }).then(receive)).catch(() => notify("That answer wasn't saved.")),
    card: async (wordId: string, status: Status) => {
      try {
        await inOrder(() => api.put<Rewards>('card', { wordId, status }).then(receive));
        return true;
      } catch (error) {
        notify(errorText(error));
        return false;
      }
    },
    score: async (game: string, score: number, clean = false) => {
      try {
        const body = { game, score, clean };
        return (await inOrder(() => api.post<Rewards & { previousBest: number | null }>('score', body).then(receive))).previousBest;
      } catch {
        notify("Your score wasn't saved.");
        return null;
      }
    },
  };
}

export const go = (path: string) => {
  location.hash = path;
};

/** The signature element: a highlighter stroke covering as much of the word as you've mastered. */
export function Marked({ children, amount = 1, draw = false }: { children: ReactNode; amount?: number; draw?: boolean }) {
  return (
    <span className={draw ? 'marked draw' : 'marked'} style={{ '--amount': amount } as CSSProperties}>
      {children}
    </span>
  );
}

export function Speak({ text }: { text: string }) {
  const { me, languages } = useApp();
  if (!('speechSynthesis' in window)) return null;
  const say = () => {
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = languages.find((l) => l.code === me.learning)?.speech ?? 'en-US';
    const voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').startsWith(me.learning));
    if (voice) speech.voice = voice;
    speechSynthesis.cancel();
    speechSynthesis.speak(speech);
  };
  return (
    <button type="button" className="icon" onClick={say} aria-label={`Hear “${text}”`} title="Hear it">
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8v4h3l4 3.5v-11L6 8zM13 7.5a3.5 3.5 0 0 1 0 5M15.3 5a7 7 0 0 1 0 10" />
      </svg>
    </button>
  );
}

export function Screen({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <main className="play">
      <header className="play-head">
        <a href="#/" className="quiet">Leave</a>
        <h1>{title}</h1>
        <div className="play-aside">{aside}</div>
      </header>
      {children}
    </main>
  );
}

export function Loading({ error, retry }: { error?: string | null; retry?: () => void }) {
  if (!error) return <p className="note" role="status">Loading…</p>;
  return (
    <div className="empty" role="alert">
      <p>{error}</p>
      {retry && <button type="button" onClick={retry}>Try again</button>}
    </div>
  );
}

export function LanguageOptions({ languages }: { languages: Language[] }) {
  return languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>);
}
