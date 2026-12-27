// Words people learn on their own, next to what a teacher gives them.
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'
import { ownText, type PracticeSummary } from './lib/practice.ts'
import { useMyWords, usePickWord, useUnpickWord } from './lib/queries.ts'

/** For someone who also has a teacher: smaller than the group's practice, which comes first. */
export function OwnPractice({ summary }: { summary: PracticeSummary }) {
  const text = ownText(summary)
  if (!text) return null
  return (
    <section className="panel own-practice" aria-labelledby="own-title">
      <span className="badge"><Icon name="bookmark" size={24} /></span>
      <div>
        <h2 id="own-title">{t('My own words')}</h2>
        <p>{text}</p>
      </div>
      <Link to="/practice" search={{ words: 'own' }} className="button"><Icon name="play" />{t('Practise')}</Link>
    </section>
  )
}

/** Under each meaning in the dictionary. */
export function PickWord({ userId, wordId, synsetId }: { userId: string; wordId: string; synsetId: string }) {
  const words = useMyWords(userId)
  const pick = usePickWord()
  const unpick = useUnpickWord()
  const [sure, setSure] = useState(false)

  if (!words.data) return null
  const mine = words.data.find((w) => w.wordId === wordId && w.synsetId === synsetId)
  const failed = (pick.isError || unpick.isError) && <p className="error" role="alert">{t('We couldn’t save that. Try again.')}</p>
  if (!mine) {
    return (
      <div className="pick">
        <button type="button" disabled={pick.isPending} onClick={() => pick.mutate({ wordId, synsetId })}><Icon name="plus" />{t('Add to my words')}</button>
        {failed}
      </div>
    )
  }
  const remove = () => unpick.mutate({ wordId, synsetId }, { onSuccess: () => setSure(false) })
  return (
    <div className="pick">
      <span className="tag known" role="status"><Icon name={mine.own ? 'check' : 'people'} size={16} />{mine.own ? t('In your words') : t('From your group')}</span>
      {mine.own && !sure && <button type="button" className="quiet danger" disabled={unpick.isPending} onClick={() => (mine.started ? setSure(true) : remove())}><Icon name="bin" />{t('Remove')}</button>}
      {mine.own && sure && (
        <div className="buttons" role="group" aria-label={t('Remove this word')}>
          <p>{t('You’ll lose your progress on it.')}</p>
          <button type="button" className="danger" disabled={unpick.isPending} onClick={remove}><Icon name="bin" />{t('Yes, remove')}</button>
          <button type="button" autoFocus onClick={() => setSure(false)}>{t('Keep')}</button>
        </div>
      )}
      {failed}
    </div>
  )
}
