// What visitors see first. It's shown outside the router, so use plain links here.
import { useState } from 'react'
import { Icon } from './Icon.tsx'
import { Logo } from './Logo.tsx'

const STEPS = [
  { icon: 'plus', title: 'The teacher adds words', about: 'From the dictionary, or by pasting a word table they already have.' },
  { icon: 'repeat', title: 'Students practise', about: 'About three minutes at a time, on their phone. Words come back until they’re known.' },
  { icon: 'target', title: 'The next lesson starts ahead', about: 'The teacher sees who practised, and which words still go wrong.' },
] as const

export function Welcome() {
  return (
    <>
      <header className="top">
        <Logo />
        <a href="/sign-in" className="button">Sign in</a>
      </header>
      <main className="welcome">
        <section className="hero">
          <div className="section">
            <h1>Words from your lessons, practised until they stick.</h1>
            <p className="lead">Your teacher picks the words. You practise them between lessons, a few minutes at a time.</p>
            <div className="buttons">
              <a href="/sign-up" className="button primary">Create a free account<Icon name="next" /></a>
            </div>
          </div>
          <Example />
        </section>

        <section className="section" aria-labelledby="how-title">
          <h2 id="how-title">How it works</h2>
          <ol className="how">
            {STEPS.map((step) => (
              <li key={step.title}>
                <span className="badge"><Icon name={step.icon} size={24} /></span>
                <h3>{step.title}</h3>
                <p>{step.about}</p>
              </li>
            ))}
          </ol>
        </section>

        <div className="forms">
          <section className="panel" aria-labelledby="students-title">
            <h2 id="students-title"><Icon name="people" />For students</h2>
            <ul className="ticks">
              <li><Icon name="check" />Practise your own lesson’s words, not somebody else’s list</li>
              <li><Icon name="check" />No rankings and no lives: a mistake just brings the word back sooner</li>
              <li><Icon name="check" />No teacher? Find your level and learn on your own</li>
            </ul>
            <div><a href="/sign-up?as=student" className="button">Start as a student</a></div>
          </section>
          <section className="panel" aria-labelledby="teachers-title">
            <h2 id="teachers-title"><Icon name="teach" />For teachers</h2>
            <ul className="ticks">
              <li><Icon name="check" />Paste a table from Word, Excel, Google Docs or a PDF</li>
              <li><Icon name="check" />Students join your group with a code</li>
              <li><Icon name="check" />See what to go over before the lesson starts</li>
            </ul>
            <div className="buttons">
              <a href="/sign-up?as=teacher" className="button">Start as a teacher</a>
              <a href="/guide">Read the one-page guide</a>
            </div>
          </section>
        </div>

        <footer className="foot">
          <p>Free, with no adverts and no tracking. For people aged 16 or over.</p>
          <nav aria-label="More about Staywords">
            <a href="/guide">Guide for teachers</a>
            <a href="/privacy">Privacy notice</a>
            <a href="/credits">Credits and licences</a>
            <a href="mailto:hello@staywords.app">hello@staywords.app</a>
          </nav>
        </footer>
      </main>
    </>
  )
}

const MEANINGS = ['easy to break', 'not wanting to do something', 'full of people']
const RIGHT = 1

/** One question to try, like those in practice. The times are the ones in schedule.ts. */
function Example() {
  const [picked, setPicked] = useState<number | null>(null)
  const look = (i: number) => (picked === null ? '' : i === RIGHT ? 'right' : i === picked ? 'wrong' : 'faded')
  return (
    <section className="panel example-question" aria-labelledby="example-title">
      <h2 id="example-title">Try one: what does it mean?</h2>
      <p className="headword"><span className="marked">reluctant</span></p>
      <div className="options long">
        {MEANINGS.map((meaning, i) => (
          <button key={meaning} type="button" className={look(i)} aria-disabled={picked !== null} onClick={() => setPicked(picked ?? i)}>{meaning}</button>
        ))}
      </div>
      <p role="status">
        {picked === null ? '' : picked === RIGHT ? <><strong>Right!</strong> In practice, you’d see it again tomorrow.</> : <><strong>Not quite.</strong> In practice, it would come back in ten minutes.</>}
      </p>
    </section>
  )
}
