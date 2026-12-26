import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, type Question, type WordDetail } from './api.ts';
import { Earned } from './rewards.tsx';
import { Loading, Marked, POS, Screen, Speak, errorText, useApp, useLoad, useRound, useSave } from './shared.tsx';

const LESSON_SIZE = 5;
const ASK: Record<Question['kind'], string> = {
  meaning: 'What does it mean?',
  word: 'Which word is this?',
  synonym: 'Which word means the same?',
  antonym: 'Which word means the opposite?',
  gap: 'Which word fits?',
  translation: 'How would you translate it?',
  spelling: 'Type the word',
};
/** In these the prompt itself is a word in the language being learned. */
const WORD_PROMPT = new Set<Question['kind']>(['meaning', 'synonym', 'antonym', 'translation']);

const plain = (text: string) => text.trim().toLowerCase().normalize('NFD').replace(/(?<!и)\p{M}/gu, '').normalize('NFC');

type Result = 'right' | 'close' | 'wrong';

function QuestionCard({ question, run, onAnswer, onNext }: { question: Question; run: number; onAnswer: (correct: boolean) => void; onNext: () => void }) {
  const { me } = useApp();
  const [given, setGiven] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const next = useRef<HTMLButtonElement>(null);
  const { kind, answer, options } = question;
  const result: Result | null =
    given === null ? null
    : given.trim().toLowerCase() === answer.toLowerCase() ? 'right'
    : kind === 'spelling' && plain(given) === plain(answer) ? 'close'
    : 'wrong';

  const submit = (value: string) => {
    if (given !== null) return;
    setGiven(value);
    onAnswer(value === answer || (kind === 'spelling' && plain(value) === plain(answer)));
  };

  useEffect(() => {
    if (given !== null) next.current?.focus();
  }, [given]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const option = options[Number(event.key) - 1];
      if (option && !event.ctrlKey && !event.metaKey && !event.altKey) submit(option);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <article className="question">
      <p className="ask">{ASK[kind]}</p>
      {WORD_PROMPT.has(kind) ? (
        <h2 className="headword" lang={me.learning}>{question.prompt} <Speak text={question.prompt} /></h2>
      ) : (
        <h2 className="clue">{question.prompt}</h2>
      )}
      <p className="pos">{POS[question.pos]}{question.hint && <span className="hint">{kind === 'gap' ? question.hint : `“${question.hint}”`}</span>}</p>

      {kind === 'spelling' ? (
        <form className="spell" onSubmit={(e: FormEvent) => { e.preventDefault(); if (typed.trim()) submit(typed); }}>
          <label>
            <span>Starts with “{[...answer][0]}”, {[...answer].length} letters</span>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} readOnly={given !== null} autoFocus lang={me.learning}
              autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} />
          </label>
          {given === null && (
            <div className="actions">
              <button type="submit" className="primary" disabled={!typed.trim()}>Check</button>
              <button type="button" className="link" onClick={() => submit('')}>I don’t know</button>
            </div>
          )}
        </form>
      ) : (
        <ol className={kind === 'meaning' ? 'options long' : 'options'}>
          {options.map((option, i) => {
            const state = given === null ? '' : option === answer ? 'right' : option === given ? 'wrong' : 'faded';
            return (
              <li key={option}>
                <button type="button" className={state} disabled={given !== null} onClick={() => submit(option)}>
                  <kbd aria-hidden="true">{i + 1}</kbd>
                  <span>{state === 'right' ? <Marked draw>{option}</Marked> : option}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <div className="feedback" aria-live="polite">
        {result && (
          <>
            <div>
              <p className={`verdict ${result}`}>
                {result === 'right' ? 'Correct' : result === 'close' ? `Correct, but watch the accents: ${answer}` : `The answer is “${answer}”`}
                {result !== 'wrong' && <span className="gain">+{kind === 'spelling' ? 15 : 10}</span>}
                {result !== 'wrong' && run >= 3 && <span className="run">{run} in a row</span>}
              </p>
              <p><b lang={me.learning}>{question.reveal.lemma}</b> {question.reveal.gloss}</p>
            </div>
            <button ref={next} type="button" className="primary" onClick={onNext}>Next</button>
          </>
        )}
      </div>
    </article>
  );
}

/** Runs through questions; a missed one comes back once at the end. */
function Quiz({ title, questions, onDone }: { title: string; questions: Question[]; onDone: (correct: number, total: number) => void }) {
  const save = useSave();
  const [queue, setQueue] = useState(questions);
  const [at, setAt] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [run, setRun] = useState(0);
  const question = queue[at]!;

  return (
    <Screen title={title} aside={`${at + 1} of ${queue.length}`}>
      <div className="meter thin"><span style={{ width: `${(at / queue.length) * 100}%` }} /></div>
      <QuestionCard
        key={at}
        question={question}
        run={run}
        onAnswer={(right) => {
          save.answer(question.wordId, question.kind, right);
          setRun(right ? run + 1 : 0);
          if (right && at < questions.length) setCorrect((n) => n + 1);
          if (!right && at < questions.length) setQueue((q) => [...q, question]);
        }}
        onNext={() => (at + 1 < queue.length ? setAt(at + 1) : onDone(correct, questions.length))}
      />
    </Screen>
  );
}

function Finished({ title, correct, total, again }: { title: string; correct: number; total: number; again?: { label: string; run: () => void } }) {
  const save = useSave();
  return (
    <Screen title={title}>
      <div className="finish">
        <h2><Marked draw>{correct} of {total}</Marked> right first time</h2>
        <p className="lede">{correct === total ? 'Nothing missed.' : 'The ones you missed will come back sooner.'}</p>
        <Earned save={() => save.finish(correct, total)} />
        <div className="actions">
          {again && <button type="button" className="primary" onClick={again.run}>{again.label}</button>}
          <a className="button" href="#/">Back to practice</a>
        </div>
      </div>
    </Screen>
  );
}

function Introduce({ word, count, onLearn, onKnown }: { word: WordDetail; count: number; onLearn: () => void; onKnown: () => void }) {
  const { me } = useApp();
  const sense = word.senses[0]!;
  const close = [...sense.synonyms, ...sense.similar].slice(0, 6);
  return (
    <Screen title="Learn" aside={`Word ${count + 1} of ${LESSON_SIZE}`}>
      <article className="question intro">
        <h2 className="headword" lang={me.learning}><Marked amount={0.15}>{word.lemma}</Marked> <Speak text={word.lemma} /></h2>
        <p className="pos">{POS[word.pos]}</p>
        <p className="gloss">{sense.gloss}</p>
        {sense.examples[0] && <p className="example">“{sense.examples[0]}”</p>}
        {word.senses[1] && <p className="note">Also: {word.senses[1].gloss}</p>}
        <dl className="links">
          {sense.translations.length > 0 && <div><dt>Translation</dt><dd>{sense.translations.map((t) => t.lemma).join(', ')}</dd></div>}
          {close.length > 0 && <div><dt>Close in meaning</dt><dd lang={me.learning}>{close.map((t) => t.lemma).join(', ')}</dd></div>}
          {sense.antonyms.length > 0 && <div><dt>Opposite</dt><dd lang={me.learning}>{sense.antonyms.map((t) => t.lemma).join(', ')}</dd></div>}
        </dl>
        <div className="actions">
          <button type="button" className="primary" onClick={onLearn}>Learn this word</button>
          <button type="button" onClick={onKnown}>I know it already</button>
        </div>
      </article>
    </Screen>
  );
}

export function Learn() {
  const { data: words, error, reload } = useLoad<WordDetail[]>('learn');
  const save = useSave();
  const [at, setAt] = useState(0);
  const [chosen, setChosen] = useState<string[]>([]);
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [score, setScore] = useState<[number, number] | null>(null);
  const [busy, setBusy] = useState(false);

  useRound(!score);
  const startQuiz = (ids: string[]) => {
    setQuizError(null);
    api.post<Question[]>('quiz', { wordIds: ids }).then(setQuestions, (e) => setQuizError(errorText(e)));
  };
  const restart = () => {
    setAt(0);
    setChosen([]);
    setQuestions(null);
    setScore(null);
    reload();
  };

  if (!words) return <Screen title="Learn"><Loading error={error} retry={reload} /></Screen>;
  if (score) return <Finished title="Lesson finished" correct={score[0]} total={score[1]} again={{ label: 'Learn 5 more', run: restart }} />;
  if (questions?.length) return <Quiz title="Learn" questions={questions} onDone={(...s) => setScore(s)} />;

  const word = words[at];
  if (chosen.length === LESSON_SIZE || (!word && chosen.length > 0)) {
    return <Screen title="Learn"><Loading error={quizError} retry={() => startQuiz(chosen)} /></Screen>;
  }
  if (!word) {
    return (
      <Screen title="Learn">
        <div className="empty">
          {words.length ? (
            <>
              <p>You knew all of those. A higher level will suit you better.</p>
              <div className="actions"><a className="button primary" href="#/settings">Change level</a><button type="button" onClick={restart}>Show more words</button></div>
            </>
          ) : <p>You’ve met every word we have at this level and above.</p>}
        </div>
      </Screen>
    );
  }
  const pick = async (status: 'learning' | 'known') => {
    if (busy) return;
    setBusy(true);
    const saved = await save.card(word.id, status);
    setBusy(false);
    if (!saved) return;
    const ids = status === 'learning' ? [...chosen, word.id] : chosen;
    setChosen(ids);
    setAt(at + 1);
    if (ids.length === LESSON_SIZE || (at + 1 === words.length && ids.length > 0)) startQuiz(ids);
  };
  return <Introduce key={word.id} word={word} count={chosen.length} onLearn={() => pick('learning')} onKnown={() => pick('known')} />;
}

export function Review() {
  const { data: questions, error, reload } = useLoad<Question[]>('review');
  const [score, setScore] = useState<[number, number] | null>(null);
  useRound(!score);
  if (!questions) return <Screen title="Review"><Loading error={error} retry={reload} /></Screen>;
  if (score) return <Finished title="Review finished" correct={score[0]} total={score[1]} />;
  if (!questions.length) {
    return (
      <Screen title="Review">
        <div className="empty">
          <p>Nothing is due. Words come back here just before you’d forget them.</p>
          <a className="button primary" href="#/learn">Learn new words</a>
        </div>
      </Screen>
    );
  }
  return <Quiz title="Review" questions={questions} onDone={(...s) => setScore(s)} />;
}

export function Spelling() {
  const { data: questions, error, reload } = useLoad<Question[]>('games/spelling');
  const save = useSave();
  const [score, setScore] = useState<[number, number] | null>(null);
  useRound(!score);
  if (!questions) return <Screen title="Spelling"><Loading error={error} retry={reload} /></Screen>;
  if (score) {
    return <Finished title="Spelling" correct={score[0]} total={score[1]} again={{ label: 'Play again', run: () => { setScore(null); reload(); } }} />;
  }
  return (
    <Quiz title="Spelling" questions={questions} onDone={(correct, total) => {
      void save.score('spelling', correct * 10);
      setScore([correct, total]);
    }} />
  );
}
