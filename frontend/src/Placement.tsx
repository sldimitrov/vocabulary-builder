import { useState } from 'react'
import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'
import { usePlacementWords, usePlace } from './lib/practice.ts'
import { useSetLevel } from './lib/queries.ts'
import { wordCount } from './lib/words.ts'
import { Failed, Loader } from './Status.tsx'

/** Finds someone's level: they tap the words they know, from easy to hard. */
export function Placement({ userId, onDone }: { userId: string; onDone: () => void }) {
  const words = usePlacementWords()
  const place = usePlace()
  const setLevel = useSetLevel(userId)
  const [known, setKnown] = useState<ReadonlySet<string>>(new Set())

  if (words.isPending) return <main><Loader /></main>
  if (words.isError) return <main><Failed retry={() => words.refetch()}>{t('We couldn’t load the words.')}</Failed></main>

  const toggle = (id: string) =>
    setKnown((before) => {
      const next = new Set(before)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const busy = place.isPending || setLevel.isPending
  return (
    <main className="stack placement">
      <div>
        <h1>{t('Which words do you know?')}</h1>
        <p>{t('Tap each word you could explain to a friend. They get harder as you go, so stop when nothing looks familiar.')}</p>
      </div>
      <div className="chips" role="group" aria-label={t('Words')}>
        {words.data.map((word) => (
          <button key={word.wordId} type="button" aria-pressed={known.has(word.wordId)} onClick={() => toggle(word.wordId)}>
            {known.has(word.wordId) ? <span className="marked draw">{word.lemma}</span> : word.lemma}
          </button>
        ))}
      </div>
      {(place.isError || setLevel.isError) && <p className="error" role="alert">{t('We couldn’t save that. Try again.')}</p>}
      <div className="buttons save-bar">
        <button type="button" className="primary" disabled={busy || known.size === 0} onClick={() => place.mutate({ shown: words.data, known: [...known] }, { onSuccess: onDone })}>
          <Icon name="check" />{known.size ? t('I know {words}', { words: wordCount(known.size) }) : t('Tap the words you know')}
        </button>
        <button type="button" disabled={busy} onClick={() => setLevel.mutate(1, { onSuccess: onDone })}>{t('I’m a beginner')}</button>
      </div>
    </main>
  )
}
