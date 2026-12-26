// Pieces shared by practice and the games.
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isRight, type Kind, type Question, type Result } from '../../supabase/functions/practice/rules.ts'
import { posName } from './lib/words.ts'
import { useOptionKeys, type Finish } from './lib/play.ts'
import { playAnswer, setSounds, soundsOn } from './lib/sound.ts'
import { Icon } from './Icon.tsx'
import { Speak } from './Speak.tsx'
import { SpellBoxes } from './SpellBoxes.tsx'
import type { useSaveRound } from './lib/practice.ts'
import { EarnedPanel } from './Rewards.tsx'
import { Dots, Failed, Loader } from './Status.tsx'

export function Screen({ title, aside, failed = false, children }: { title: string; aside?: ReactNode; failed?: boolean; children: ReactNode }) {
  return (
    <main className="play">
      <header className="play-head">
        <Link to="/" className="leave" aria-label="Leave" title="Leave"><Icon name="cross" size={24} /></Link>
        <h1>{title}</h1>
        <div className="play-aside">{aside}<SoundSwitch /></div>
      </header>
      {failed && <p className="notice" role="status">Some of your answers weren’t saved. You can keep going.</p>}
      {children}
    </main>
  )
}

function SoundSwitch() {
  const [on, setOn] = useState(soundsOn)
  const change = () => {
    setSounds(!on)
    setOn(!on)
    playAnswer(true) // lets them hear what they turned on
  }
  const label = on ? 'Turn sounds off' : 'Turn sounds on'
  return <button type="button" className="sounds" aria-label={label} title={label} onClick={change}><Icon name={on ? 'sound' : 'mute'} size={22} /></button>
}

/** While a round is being fetched, or when that failed. */
export function Waiting({ title, failed, retry }: { title: string; failed: boolean; retry: () => void }) {
  return (
    <Screen title={title}>
      {failed ? (
        <Failed retry={retry}>We couldn’t start this round.</Failed>
      ) : (
        <Loader />
      )}
    </Screen>
  )
}

export function Marked({ children }: { children: ReactNode }) {
  return <span className="marked draw">{children}</span>
}

export function Meter({ part, className = '' }: { part: number; className?: string }) {
  return <div className={`meter ${className}`}><span style={{ width: `${part * 100}%` }} /></div>
}

// Finishing -------------------------------------------------------------------------------------

export type Missed = { wordId: string | null; term: string; answer: string }

export function Finished({ title, finish, save, again, missed = [], children }: {
  title: string
  finish: Finish
  save: Pick<ReturnType<typeof useSaveRound>, 'failed' | 'earned'>
  again: { label: string; run: () => void }
  missed?: Missed[]
  children: (result: Result) => ReactNode
}) {
  const { result } = finish
  return (
    <Screen title={title} failed={save.failed}>
      <div className="finish">
        {!result && !finish.failed && <Dots label="Saving your round" />}
        {finish.failed && (
          <Failed retry={finish.retry}>We couldn’t save this round.</Failed>
        )}
        {result && <div role="status">{children(result)}</div>}
        {save.earned && save.earned.earned.xp > 0 && <EarnedPanel {...save.earned} />}
        <div className="buttons">
          <button type="button" className="primary" onClick={again.run}><Icon name="repeat" />{again.label}</button>
          <Link to="/" className="button"><Icon name="home" />Back to home</Link>
        </div>
        {missed.length > 0 && (
          <section className="missed">
            <h3>Words you missed</h3>
            <ul>
              {missed.map((word) => (
                <li key={word.term}>
                  {word.wordId ? <Link to="/words/$wordId" params={{ wordId: word.wordId }}>{word.term}</Link> : word.term} means {word.answer}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Screen>
  )
}

export function Score({ result, detail }: { result: Result; detail: string }) {
  const score = result.score ?? 0
  return (
    <>
      <h2><Marked>{score} points</Marked></h2>
      <p>
        {detail}
        {result.best !== null && (score > result.best ? ` New best, up from ${result.best}.` : ` Your best is ${result.best}.`)}
      </p>
    </>
  )
}

// Questions -------------------------------------------------------------------------------------

const ASK: Record<Kind, string> = {
  meaning: 'What does it mean?',
  word: 'Which word is this?',
  synonym: 'Which word means the same?',
  antonym: 'Which word means the opposite?',
  gap: 'Which word fits?',
  spelling: 'Fill in the missing letters',
  match: 'Which word means the same?',
}
/** In these the prompt is a word, not a sentence. */
const WORD_PROMPT = new Set<Kind>(['meaning', 'synonym', 'antonym', 'match'])

/** `position` is the question's place in the whole round, which is how the server knows it. */
export type Asked = { question: Question; position: number }

/** Runs through questions; a missed one comes back once at the end. */
export function Quiz({ title, asked, failed, onAnswer, onDone }: {
  title: string
  asked: Asked[]
  failed: boolean
  onAnswer: (position: number, given: string) => void
  onDone: () => void
}) {
  const [queue, setQueue] = useState(asked)
  const [at, setAt] = useState(0)
  const [run, setRun] = useState(0)
  const current = queue[at]
  if (!current) return null

  const answer = (given: string) => {
    const right = isRight(current.question, given)
    playAnswer(right)
    onAnswer(current.position, given)
    setRun(right ? run + 1 : 0)
    if (!right && at < asked.length) setQueue([...queue, current])
  }
  return (
    <Screen title={title} aside={`${at + 1} of ${queue.length}`} failed={failed}>
      <Meter part={at / queue.length} />
      <QuestionCard key={at} question={current.question} run={run} onAnswer={answer} onNext={() => (at + 1 < queue.length ? setAt(at + 1) : onDone())} />
    </Screen>
  )
}

function QuestionCard({ question, run, onAnswer, onNext }: { question: Question; run: number; onAnswer: (given: string) => void; onNext: () => void }) {
  const [given, setGiven] = useState<string | null>(null)
  const card = useRef<HTMLElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const { kind, answer, options, prompt } = question
  const typed = options.length === 0
  const right = given !== null && isRight(question, given)
  const exact = given?.trim().toLowerCase() === answer.toLowerCase()

  const submit = (value: string) => {
    if (given !== null) return
    setGiven(value)
    onAnswer(value)
  }

  // The keyboard follows along: to the new question, then to Next. A typed question focuses its own input.
  useEffect(() => {
    if (!typed) card.current?.focus()
  }, [typed])
  useEffect(() => {
    if (given !== null) next.current?.focus()
  }, [given])
  useOptionKeys(options, submit)

  return (
    <article className="question" ref={card} tabIndex={-1}>
      <p className="ask">{ASK[kind]}</p>
      {WORD_PROMPT.has(kind) ? <h2 className="headword">{prompt} <Speak text={prompt} /></h2> : <h2 className="clue">{prompt}</h2>}
      {(question.pos || question.hint) && (
        <p className="pos">{question.pos && posName(question.pos)}{question.hint && <span className="hint">{question.hint}</span>}</p>
      )}

      {typed ? (
        <SpellBoxes answer={answer} given={given} onSubmit={submit} />
      ) : (
        <Options options={options} answer={answer} given={given} long={kind === 'meaning'} onChoose={submit} />
      )}

      <div className="feedback">
        <div aria-live="polite">
          {given !== null && (
            <>
              <p className={right ? 'verdict right' : 'verdict wrong'}>
                <Icon name={right ? 'check' : 'cross'} />{!right ? `The answer is “${answer}”` : exact || !typed ? 'Correct' : `Correct. It’s written “${answer}”`}
                {right && run >= 3 && <span className="run">{run} in a row</span>}
              </p>
              <p><b>{question.reveal.lemma}</b> {question.reveal.gloss}</p>
            </>
          )}
        </div>
        {given !== null && <button ref={next} type="button" className="primary" onClick={onNext}>Next<Icon name="next" /></button>}
      </div>
    </article>
  )
}

export function Options({ options, answer, given, long = false, onChoose }: {
  options: string[]
  answer: string
  given: string | null
  long?: boolean
  onChoose: (option: string) => void
}) {
  return (
    <ol className={long ? 'options long' : 'options'}>
      {options.map((option, i) => {
        const state = given === null ? '' : option === answer ? 'right' : option === given ? 'wrong' : 'faded'
        return (
          <li key={option}>
            <button type="button" className={state} aria-disabled={given !== null} onClick={() => onChoose(option)}>
              <kbd aria-hidden="true">{i + 1}</kbd>
              <span>{state === 'right' ? <Marked>{option}</Marked> : option}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
