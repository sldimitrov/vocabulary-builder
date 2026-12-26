import { useEffect, useState } from 'react';
import type { Pair, Question } from './api.ts';
import { CountUp, Earned } from './rewards.tsx';
import { Loading, Marked, Screen, useApp, useLoad, useRound, useSave } from './shared.tsx';

const SPRINT_MS = 60_000;
type Missed = { wordId: string; lemma: string; answer: string };

function Missed({ words }: { words: Missed[] }) {
  const { me, openWord } = useApp();
  const save = useSave();
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  if (!words.length) return null;
  return (
    <section className="missed">
      <h3>Words you missed</h3>
      <ul>
        {words.map((w) => (
          <li key={w.wordId}>
            <span lang={me.learning}><button type="button" className="link" onClick={() => openWord(w.wordId)}>{w.lemma}</button> means {w.answer}</span>
            <button type="button" disabled={added.has(w.wordId)} onClick={async () => {
              if (await save.card(w.wordId, 'learning')) setAdded((s) => new Set(s).add(w.wordId));
            }}>
              {added.has(w.wordId) ? 'Added' : 'Add to dictionary'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function GameOver({ game, title, score, detail, missed, clean = false, again }: {
  game: string; title: string; score: number; detail: string; missed: Missed[]; clean?: boolean; again: () => void;
}) {
  const save = useSave();
  const [best, setBest] = useState<number | null>(null);
  return (
    <Screen title={title}>
      <div className="finish">
        <h2><Marked draw><CountUp to={score} /> points</Marked></h2>
        <p className="lede">{detail}{best !== null && (score > best ? ` New best, up from ${best}.` : ` Your best is ${best}.`)}</p>
        <div className="actions">
          <button type="button" className="primary" onClick={again}>Play again</button>
          <a className="button" href="#/">Back to practice</a>
        </div>
        <Earned save={() => void save.score(game, score, clean).then(setBest)} />
        <Missed words={missed} />
      </div>
    </Screen>
  );
}

export function Sprint() {
  const { data: questions, error, reload } = useLoad<Question[]>('games/sprint');
  const [round, setRound] = useState(0);
  const [started, setStarted] = useState(false);
  if (!questions) return <Screen title="Synonym Sprint"><Loading error={error} retry={reload} /></Screen>;
  if (!started) {
    return (
      <Screen title="Synonym Sprint">
        <div className="finish">
          <h2>60 seconds</h2>
          <p className="lede">Pick the word that means the same. Every five right in a row raises your multiplier, up to ×4. A miss resets it.</p>
          <div className="actions"><button type="button" className="primary" autoFocus onClick={() => setStarted(true)}>Start</button></div>
        </div>
      </Screen>
    );
  }
  return <SprintRound key={round} questions={questions} again={() => { setStarted(false); setRound(round + 1); reload(); }} />;
}

function SprintRound({ questions, again }: { questions: Question[]; again: () => void }) {
  const { me } = useApp();
  const save = useSave();
  const [endsAt] = useState(() => Date.now() + SPRINT_MS);
  const [now, setNow] = useState(Date.now);
  const [at, setAt] = useState(0);
  const [given, setGiven] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [right, setRight] = useState(0);
  const [missed, setMissed] = useState<Missed[]>([]);
  const question = questions[at];
  const left = Math.max(0, endsAt - now);
  const over = left === 0 || !question;
  useRound(!over);
  const multiplier = Math.min(4, 1 + Math.floor(combo / 5));

  useEffect(() => {
    if (over) return;
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [over]);
  useEffect(() => {
    if (given === null || !question) return;
    const timer = setTimeout(() => { setGiven(null); setAt((n) => n + 1); }, given === question.answer ? 300 : 1100);
    return () => clearTimeout(timer);
  }, [given, question]);

  const choose = (option: string) => {
    if (over || given !== null) return;
    const correct = option === question.answer;
    setGiven(option);
    save.answer(question.wordId, 'synonym', correct);
    if (correct) {
      setScore(score + 10 * multiplier);
      setCombo(combo + 1);
      setRight(right + 1);
    } else {
      setCombo(0);
      setMissed([...missed, { wordId: question.wordId, lemma: question.prompt, answer: question.answer }]);
    }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const option = question?.options[Number(event.key) - 1];
      if (option && !event.repeat) choose(option);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (over) {
    return <GameOver game="sprint" title="Synonym Sprint" score={score} missed={missed} again={again}
      detail={`${right} right, ${missed.length} missed.`} />;
  }
  return (
    <Screen title="Synonym Sprint" aside={<span className={left <= 10_000 ? 'hurry' : ''}>{Math.ceil(left / 1000)}s</span>}>
      <div className={`meter thin heat-${multiplier}`}><span style={{ width: `${(left / SPRINT_MS) * 100}%` }} /></div>
      <article className="question">
        <p className="ask">{score} points{multiplier > 1 && <> <span key={multiplier} className="pop"><Marked draw>×{multiplier}</Marked></span></>}
          {given === question.answer && <span className="gain">+{10 * Math.min(4, 1 + Math.floor((combo - 1) / 5))}</span>}</p>
        <h2 className="headword" lang={me.learning}>{question.prompt}</h2>
        <ol className="options" lang={me.learning}>
          {question.options.map((option, i) => {
            const state = given === null ? '' : option === question.answer ? 'right' : option === given ? 'wrong' : 'faded';
            return (
              <li key={`${at}:${option}`}>
                <button type="button" className={state} aria-disabled={given !== null} onClick={() => choose(option)}>
                  <kbd aria-hidden="true">{i + 1}</kbd>
                  <span>{state === 'right' ? <Marked draw>{option}</Marked> : option}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </article>
    </Screen>
  );
}

export function Match() {
  const { data: pairs, error, reload } = useLoad<Pair[]>('games/match');
  const [round, setRound] = useState(0);
  if (!pairs) return <Screen title="Match"><Loading error={error} retry={reload} /></Screen>;
  return <MatchRound key={round} pairs={pairs} again={() => { setRound(round + 1); reload(); }} />;
}

type Tile = { key: string; pair: Pair; side: 'left' | 'right'; text: string };
const mix = <T,>(items: T[]) => items.map((item) => [Math.random(), item] as const).sort((a, b) => a[0] - b[0]).map(([, item]) => item);

function MatchRound({ pairs, again }: { pairs: Pair[]; again: () => void }) {
  const { me } = useApp();
  const save = useSave();
  const [columns] = useState(() =>
    (['left', 'right'] as const).map((side) => mix(pairs.map((pair): Tile => ({ key: `${side}:${pair.wordId}`, pair, side, text: pair[side] })))),
  );
  const [startedAt] = useState(Date.now);
  const [seconds, setSeconds] = useState(0);
  const [picked, setPicked] = useState<Tile | null>(null);
  const [clash, setClash] = useState<string[]>([]);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [missed, setMissed] = useState<ReadonlySet<string>>(new Set());
  const [misses, setMisses] = useState(0);
  const over = done.size === pairs.length;
  useRound(!over);

  useEffect(() => {
    if (over) return;
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250);
    return () => clearInterval(timer);
  }, [over, startedAt]);
  useEffect(() => {
    if (!clash.length) return;
    const timer = setTimeout(() => setClash([]), 500);
    return () => clearTimeout(timer);
  }, [clash]);

  const pick = (tile: Tile) => {
    if (done.has(tile.pair.wordId)) return;
    if (!picked || picked.side === tile.side) return setPicked(picked?.key === tile.key ? null : tile);
    setPicked(null);
    const id = tile.pair.wordId;
    if (picked.pair.wordId === id) {
      setDone(new Set(done).add(id));
      save.answer(id, 'match', !missed.has(id));
    } else {
      setClash([picked.key, tile.key]);
      setMisses(misses + 1);
      setMissed(new Set([...missed, id, picked.pair.wordId]));
    }
  };

  if (!pairs.length) return <Screen title="Match"><div className="empty"><p>Not enough synonyms at this level yet. Try another level in Settings.</p></div></Screen>;
  if (over) {
    return <GameOver game="match" title="Match" score={Math.max(10, 300 - seconds * 3 - misses * 15)} clean={misses === 0} again={again}
      detail={`All matched in ${seconds} seconds with ${misses} ${misses === 1 ? 'miss' : 'misses'}.`}
      missed={pairs.filter((p) => missed.has(p.wordId)).map((p) => ({ wordId: p.wordId, lemma: p.left, answer: p.right }))} />;
  }
  return (
    <Screen title="Match" aside={`${seconds}s`}>
      <p className="ask center">Tap a word, then its synonym</p>
      <div className="tiles" lang={me.learning}>
        {columns.map((tiles, i) => (
          <div key={i}>
            {tiles.map((tile) => {
              const matched = done.has(tile.pair.wordId);
              return (
                <button key={tile.key} type="button" disabled={matched} aria-pressed={picked?.key === tile.key}
                  className={matched ? 'matched' : clash.includes(tile.key) ? 'clash' : ''} onClick={() => pick(tile)}>
                  {matched ? <Marked draw>{tile.text}</Marked> : tile.text}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </Screen>
  );
}
