import { useEffect, useState, type SubmitEvent } from 'react'
import { t, tx } from './lib/i18n.ts'
import { useAddItem, useCustomWords, useWord, useWordSearch, type WordHit, type WordList } from './lib/queries.ts'
import { levelName, posName, readOwnWord } from './lib/words.ts'
import { OwnWordFields } from './OwnWord.tsx'
import { Icon } from './Icon.tsx'
import { Dots, Failed } from './Status.tsx'

/** Where a teacher finds words for a list: the dictionary, their earlier own words, or a new one. */
export function AddWords({ list }: { list: WordList }) {
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<WordHit | null>(null)
  const [writing, setWriting] = useState(false)
  const [note, setNote] = useState('')
  const found = useWordSearch(query)
  const own = useCustomWords(list.groupId)
  const add = useAddItem(list)

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 200)
    return () => clearTimeout(timer)
  }, [text])

  const added = (term: string) => {
    setNote(t('Added “{term}”.', { term }))
    setText('')
    setQuery('')
    setChosen(null)
    setWriting(false)
  }
  const type = (value: string) => {
    setText(value)
    setChosen(null)
    setNote('')
  }
  const submitOwn = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const word = readOwnWord(event.currentTarget)
    add.mutate(word, { onSuccess: () => added(word.term) })
  }

  const ownMatches = query
    ? (own.data ?? []).filter((w) => w.term.toLowerCase().includes(query.toLowerCase()) && !list.items.some((i) => i.customWordId === w.id))
    : []
  const failed = add.isError && <p className="error" role="alert">{t('We couldn’t add the word. Try again.')}</p>

  if (writing) {
    return (
      <form className="panel" onSubmit={submitOwn}>
        <h2>{t('Your own word or phrase')}</h2>
        <OwnWordFields term={text.trim()} />
        {failed}
        <div className="buttons">
          <button type="submit" className="primary" disabled={add.isPending}><Icon name="plus" />{t('Add to the list')}</button>
          <button type="button" onClick={() => setWriting(false)}>{t('Back to search')}</button>
        </div>
      </form>
    )
  }

  return (
    <section className="panel" aria-labelledby="add-title">
      <h2 id="add-title"><Icon name="plus" />{t('Add words')}</h2>
      <label>
        {t('Find a word or phrase')}
        <input type="search" value={text} onChange={(e) => type(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </label>
      <p role="status" hidden={!note}>{note}</p>
      {failed}

      {chosen ? (
        <Meanings word={chosen} list={list} busy={add.isPending} onBack={() => setChosen(null)}
          onPick={(synsetId) => add.mutate({ wordId: chosen.id, synsetId }, { onSuccess: () => added(chosen.lemma) })} />
      ) : query && (
        <>
          {found.isPending && <Dots label={t('Searching')} />}
          {found.isError && (
            <Failed retry={() => found.refetch()}>{t('We couldn’t search the dictionary.')}</Failed>
          )}
          {ownMatches.length > 0 && (
            <ul className="entries" aria-label={t('Your own words')}>
              {ownMatches.map((word) => (
                <li key={word.id}>
                  <button type="button" disabled={add.isPending} onClick={() => add.mutate({ customWordId: word.id }, { onSuccess: () => added(word.term) })}>
                    <span className="lemma">{word.term}</span>
                    <span className="pos">{t('your own')}</span>
                    <span className="level">{t('Add')}</span>
                    <span className="gloss">{word.explanation}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {found.data?.length === 0 && ownMatches.length === 0 && <p role="status">{t('Nothing starts with “{query}”.', { query })}</p>}
          {found.data && found.data.length > 0 && (
            <ul className="entries" aria-label={t('Dictionary')}>
              {found.data.slice(0, 8).map((word) => (
                <li key={word.id}>
                  <button type="button" onClick={() => setChosen(word)}>
                    <span className="lemma">{word.lemma}</span>
                    <span className="pos">{posName(word.pos)}</span>
                    <span className="level">{levelName(word.level)}</span>
                    <span className="gloss">{word.gloss}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p><button type="button" onClick={() => setWriting(true)}><Icon name="pencil" />{t('Write your own word or phrase')}</button></p>
    </section>
  )
}

function Meanings({ word, list, busy, onBack, onPick }: { word: WordHit; list: WordList; busy: boolean; onBack: () => void; onPick: (synsetId: string) => void }) {
  const details = useWord(word.id)
  return (
    <div className="stack">
      <p>
        {tx('Which meaning of {word}?', { word: <><strong className="lemma">{word.lemma}</strong> <span className="pos">{posName(word.pos)}</span></> })}{' '}
        <button type="button" className="link" onClick={onBack}>{t('Back to results')}</button>
      </p>
      {details.isPending && <Dots />}
      {details.isError && (
        <Failed retry={() => details.refetch()}>{t('We couldn’t load the meanings.')}</Failed>
      )}
      {details.data && (
        <ol className="senses">
          {details.data.senses.map((sense) => {
            const there = list.items.some((i) => i.wordId === word.id && i.synsetId === sense.id)
            return (
              <li key={sense.id}>
                <p>{sense.gloss}</p>
                {sense.examples.slice(0, 1).map((example) => <p key={example} className="example">“{example}”</p>)}
                <div><button type="button" disabled={busy || there} aria-label={t('Add: {meaning}', { meaning: sense.gloss })} onClick={() => onPick(sense.id)}><Icon name={there ? 'check' : 'plus'} />{there ? t('On the list') : t('Add')}</button></div>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
