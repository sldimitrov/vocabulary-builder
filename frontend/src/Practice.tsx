import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { keyOf, type Intro, type Round, type Words } from '../../supabase/functions/practice/rules.ts'
import { t, tx } from './lib/i18n.ts'
import { useFinish } from './lib/play.ts'
import { useListsMoved, useRound, useSaveRound } from './lib/practice.ts'
import { posName } from './lib/words.ts'
import { ListsMoved } from './ListBar.tsx'
import { Finished, Marked, Quiz, Screen, Waiting } from './Play.tsx'
import { Icon } from './Icon.tsx'
import { Speak } from './Speak.tsx'

/** `list` is for practising one of a teacher's lists. */
export function Practice({ words, list }: { words: Words; list?: string }) {
  const { round, turn, restart } = useRound('practice', words, list)
  const own = words === 'own'
  const title = own ? t('My words') : t('Practice')
  if (!round.data) return <Waiting title={title} failed={round.isError} retry={() => round.refetch()} />
  if (round.data.questions.length === 0) {
    return (
      <Screen title={title}>
        <div className="finish">
          <h2>{t('Nothing is due')}</h2>
          <p>{own ? t('Add words you like in the dictionary, or find your level to get new ones.') : t('New words from your teacher come up here.')} {t('Words you’ve practised come back just before you’d forget them.')}</p>
          <div className="buttons">
            {own && <Link to="/dictionary" className="button"><Icon name="book" />{t('Open the dictionary')}</Link>}
            {own && <Link to="/placement" className="button"><Icon name="target" />{t('Find my level')}</Link>}
            <Link to="/" className="button"><Icon name="home" />{t('Back to home')}</Link>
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
  const moved = useListsMoved()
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
      <Finished title={title} finish={finish} save={save} again={{ label: t('Practise more'), run: again }}>
        {({ correct, total }) => total === 0 ? (
          <>
            <h2>{t('You knew all of those')}</h2>
            <p>{t('We’ll check them again much later.')}</p>
            <ListsMoved moved={moved} />
          </>
        ) : (
          <>
            <h2>{tx('{count} right first time', { count: <Marked>{t('{n} of {total}', { n: correct, total })}</Marked> })}</h2>
            <p>{correct === total ? t('Nothing missed.') : t('The ones you missed will come back sooner.')}</p>
            <ListsMoved moved={moved} />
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
    return <Introduce key={at} intro={intro} count={t('Word {n} of {total}', { n: at + 1, total: round.intros.length })} failed={save.failed} onLearn={() => setAt(at + 1)} onKnown={know} />
  }
  return <Quiz title={title} asked={without(known)} failed={save.failed} onAnswer={save.answer} onDone={end} />
}

function Introduce({ intro, count, failed, onLearn, onKnown }: { intro: Intro; count: string; failed: boolean; onLearn: () => void; onKnown: () => void }) {
  return (
    <Screen title={t('New words')} aside={count} failed={failed}>
      <article className="question">
        <h2 className="headword">{intro.lemma} <Speak text={intro.lemma} /></h2>
        {intro.pos && <p className="pos">{posName(intro.pos)}</p>}
        <p>{intro.gloss}</p>
        {intro.example && <p className="example">“{intro.example}”</p>}
        {(intro.close.length > 0 || intro.opposite.length > 0) && (
          <dl className="links">
            {intro.close.length > 0 && <div><dt>{t('Close in meaning')}</dt><dd>{intro.close.join(', ')}</dd></div>}
            {intro.opposite.length > 0 && <div><dt>{t('Opposite')}</dt><dd>{intro.opposite.join(', ')}</dd></div>}
          </dl>
        )}
        <div className="buttons">
          <button type="button" className="primary" autoFocus onClick={onLearn}><Icon name="plus" />{t('Learn this word')}</button>
          <button type="button" onClick={onKnown}><Icon name="check" />{t('I know it already')}</button>
        </div>
      </article>
    </Screen>
  )
}
