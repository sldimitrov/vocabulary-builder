// What visitors see first. It's shown outside the router, so use plain links here.
import { useState } from 'react'
import creator from './creator.jpg'
import { Icon } from './Icon.tsx'
import { LanguageSwitch } from './LanguageSwitch.tsx'
import { Logo } from './Logo.tsx'
import { t } from './lib/i18n.ts'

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
        <div className="top-end"><LanguageSwitch /><a href="/sign-in" className="button">{t('Sign in')}</a></div>
      </header>
      <main className="welcome">
        <section className="hero">
          <div className="section">
            <h1>{t('Words from your lessons, practised until they stick.')}</h1>
            <p className="lead">{t('Your teacher picks the words. You practise them between lessons, a few minutes at a time.')}</p>
            <div className="buttons">
              <a href="/sign-up" className="button primary">{t('Create a free account')}<Icon name="next" /></a>
            </div>
          </div>
          <Example />
        </section>

        <section className="section" aria-labelledby="how-title">
          <h2 id="how-title">{t('How it works')}</h2>
          <ol className="how">
            {STEPS.map((step) => (
              <li key={step.title}>
                <span className="badge"><Icon name={step.icon} size={24} /></span>
                <h3>{t(step.title)}</h3>
                <p>{t(step.about)}</p>
              </li>
            ))}
          </ol>
        </section>

        <div className="forms">
          <section className="panel" aria-labelledby="students-title">
            <h2 id="students-title"><Icon name="people" />{t('For students')}</h2>
            <ul className="ticks">
              <li><Icon name="check" />{t('Practise your own lesson’s words, not somebody else’s list')}</li>
              <li><Icon name="check" />{t('No rankings and no lives: a mistake just brings the word back sooner')}</li>
              <li><Icon name="check" />{t('No teacher? Find your level and learn on your own')}</li>
            </ul>
            <div><a href="/sign-up?as=student" className="button">{t('Start as a student')}</a></div>
          </section>
          <section className="panel" aria-labelledby="teachers-title">
            <h2 id="teachers-title"><Icon name="teach" />{t('For teachers')}</h2>
            <ul className="ticks">
              <li><Icon name="check" />{t('Paste a table from Word, Excel, Google Docs or a PDF')}</li>
              <li><Icon name="check" />{t('Students join your group with a code')}</li>
              <li><Icon name="check" />{t('See what to go over before the lesson starts')}</li>
            </ul>
            <div className="buttons">
              <a href="/sign-up?as=teacher" className="button">{t('Start as a teacher')}</a>
              <a href="/guide">{t('Read the one-page guide')}</a>
            </div>
          </section>
        </div>

        <section className="section story" aria-labelledby="story-title">
          {/* No description: the text next to it says who this is. */}
          <img src={creator} alt="" width={480} height={480} loading="lazy" />
          <div className="section">
            <h2 id="story-title">{t('Who’s behind Staywords')}</h2>
            <p>{t('My name is Slavi Dimitrov, and I love learning languages. Every new word opens up new possibilities.')}</p>
            <p>{t('But learning words used to mean carrying a dictionary and a notebook, and writing each word twenty times. I dreamed of something better for more than four years, and over the winter holidays of 2026 I finally built it.')}</p>
            <p>{t('I want Staywords to make learning words enjoyable again. If you have an idea or a question, write to me:')} <a href="mailto:hello@staywords.app">hello@staywords.app</a></p>
          </div>
        </section>

        <footer className="foot">
          <p>{t('Free, with no adverts and no tracking. For people aged 16 or over.')}</p>
          <nav aria-label={t('More about Staywords')}>
            <a href="/guide">{t('Guide for teachers')}</a>
            <a href="/privacy">{t('Privacy notice')}</a>
            <a href="/credits">{t('Credits and licences')}</a>
            <a href="mailto:hello@staywords.app">hello@staywords.app</a>
          </nav>
        </footer>
      </main>
    </>
  )
}

const MEANINGS = ['easy to break', 'not wanting to do something', 'full of people'] as const
const RIGHT = 1

/** One question to try, like those in practice. The times are the ones in schedule.ts. */
function Example() {
  const [picked, setPicked] = useState<number | null>(null)
  const look = (i: number) => (picked === null ? '' : i === RIGHT ? 'right' : i === picked ? 'wrong' : 'faded')
  return (
    <section className="panel example-question" aria-labelledby="example-title">
      <h2 id="example-title">{t('Try one: what does it mean?')}</h2>
      <p className="headword"><span className="marked">reluctant</span></p>
      <div className="options long">
        {MEANINGS.map((meaning, i) => (
          <button key={meaning} type="button" className={look(i)} aria-disabled={picked !== null} onClick={() => setPicked(picked ?? i)}>{t(meaning)}</button>
        ))}
      </div>
      <p role="status">
        {picked === null ? '' : picked === RIGHT ? <><strong>{t('Right!')}</strong> {t('In practice, you’d see it again tomorrow.')}</> : <><strong>{t('Not quite.')}</strong> {t('In practice, it would come back in ten minutes.')}</>}
      </p>
    </section>
  )
}
