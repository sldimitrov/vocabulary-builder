import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { keyOf, type Intro, type Round, type Words } from '../../supabase/functions/practice/rules.ts'
import { useFinish } from './lib/play.ts'
import { useRound, useSaveRound } from './lib/practice.ts'
import { posName } from './lib/words.ts'
import { Finished, Marked, Quiz, Screen, Waiting } from './Play.tsx'
import { Icon } from './Icon.tsx'
import { Speak } from './Speak.tsx'

export function Practice({ words }: { words: Words }) {
  const { round, turn, restart } = useRound('practice', words)
  const own = words === 'own'
  const title = own ? 'My words' : 'Practice'
  if (!round.data) return <Waiting title={title} failed={round.isError} retry={() => round.refetch()} />
  if (round.data.questions.length === 0) {
    return (
      <Screen title={title}>
        <div className="finish">
          <h2>Nothing is due</h2>
          <p>{own ? 'Add words you like in the dictionary, or find your level to get new ones.' : 'New words from your teacher come up here.'} Words you’ve practised come back just before you’d forget them.</p>
          <div className="buttons">
            {own && <Link to="/dictionary" className="button"><Icon name="book" />Open the dictionary</Link>}
            {own && <Link to="/placement" className="button"><Icon name="target" />Find my level</Link>}
            <Link to="/" className="button"><Icon name="home" />Back to home</Link>
          </div>
        </div>
      </Screen>
    )
  }
  return <PracticeRound key={turn} title={title} round={round.data} again={restart} />
}

function PracticeRound({ title, round, again }: { title: string; round: Round; again: () => void }) {
  const save = useSaveRound(round.id)
  const finish = useFinish(save.finish)
  const [at, setAt] = useState(0)
  const [known, setKnown] = useState<ReadonlySet<string>>(new Set())
  const [done, setDone] = useState(false)

  const without = (skipped: ReadonlySet<string>) =>
    round.questions.map((question, position) => ({ question, position })).filter(({ question }) => !skipped.has(keyOf(question.word)))
  const end = () => {
    setDone(true)
    finish.start()
  }

  if (done) {
    return (
      <Finished title={title} finish={finish} save={save} again={{ label: 'Practise more', run: again }}>
        {({ correct, total }) => total === 0 ? (
          <>
            <h2>You knew all of those</h2>
            <p>We’ll check them again much later.</p>
          </>
        ) : (
          <>
            <h2><Marked>{correct} of {total}</Marked> right first time</h2>
            <p>{correct === total ? 'Nothing missed.' : 'The ones you missed will come back sooner.'}</p>
          </>
        )}
      </Finished>
    )
  }

  const intro = round.intros[at]
  if (intro) {
    const know = () => {
      const skipped = new Set(known).add(keyOf(intro.word))
      save.known(intro.word)
      setKnown(skipped)
      setAt(at + 1)
      if (at + 1 === round.intros.length && without(skipped).length === 0) end()
    }
    return <Introduce key={at} intro={intro} count={`Word ${at + 1} of ${round.intros.length}`} failed={save.failed} onLearn={() => setAt(at + 1)} onKnown={know} />
  }
  return <Quiz title={title} asked={without(known)} failed={save.failed} onAnswer={save.answer} onDone={end} />
}

function Introduce({ intro, count, failed, onLearn, onKnown }: { intro: Intro; count: string; failed: boolean; onLearn: () => void; onKnown: () => void }) {
  return (
    <Screen title="New words" aside={count} failed={failed}>
      <article className="question">
        <h2 className="headword">{intro.lemma} <Speak text={intro.lemma} /></h2>
        {intro.pos && <p className="pos">{posName(intro.pos)}</p>}
        <p>{intro.gloss}</p>
        {intro.example && <p className="example">“{intro.example}”</p>}
        {(intro.close.length > 0 || intro.opposite.length > 0) && (
          <dl className="links">
            {intro.close.length > 0 && <div><dt>Close in meaning</dt><dd>{intro.close.join(', ')}</dd></div>}
            {intro.opposite.length > 0 && <div><dt>Opposite</dt><dd>{intro.opposite.join(', ')}</dd></div>}
          </dl>
        )}
        <div className="buttons">
          <button type="button" className="primary" autoFocus onClick={onLearn}><Icon name="plus" />Learn this word</button>
          <button type="button" onClick={onKnown}><Icon name="check" />I know it already</button>
        </div>
      </article>
    </Screen>
  )
}
