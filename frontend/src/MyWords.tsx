import { Link } from '@tanstack/react-router'
import { useState, type CSSProperties } from 'react'
import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'
import { comesBack } from './lib/dates.ts'
import { ownText, usePracticeSummary } from './lib/practice.ts'
import { useMyWords, type MyWord } from './lib/queries.ts'
import { posName } from './lib/words.ts'
import { Failed, Loader } from './Status.tsx'

/** What's being looked at. It lives in the address. */
export type WordFilter = { q?: string; show?: 'waiting' | 'learning' | 'known'; sort?: 'new' }

const PAGE = 60
/** A word is known once it survives a gap of this many days. */
const KNOWN_AFTER = 21

export function MyWords({ userId, filter, onFilter }: { userId: string; filter: WordFilter; onFilter: (filter: WordFilter) => void }) {
  const words = useMyWords(userId)
  const summary = usePracticeSummary(userId)
  const [shown, setShown] = useState(PAGE)

  if (words.isPending || summary.isPending) return <main><Loader /></main>
  if (words.isError) return <main><Failed retry={() => words.refetch()}>{t('We couldn’t load your words.')}</Failed></main>
  const ready = summary.data && ownText(summary.data)
  const start = (
    <div className="buttons">
      {ready && <Link to="/practice" search={{ words: 'own' }} className="button primary"><Icon name="play" />{t('Practise my own words')}</Link>}
      <Link to="/dictionary" className="button"><Icon name="plus" />{t('Add a word')}</Link>
      {summary.data?.level === null && <Link to="/placement" className="button"><Icon name="target" />{t('Find my level')}</Link>}
    </div>
  )
  if (words.data.length === 0) {
    return (
      <main className="empty">
        <span className="badge"><Icon name="bookmark" size={32} /></span>
        <h1>{t('Your words will be here')}</h1>
        <p>{t('Every word you practise is kept on this page. You can also add words you like from the dictionary.')}</p>
        {start}
      </main>
    )
  }

  const change = (next: WordFilter) => {
    setShown(PAGE)
    onFilter({ ...filter, ...next })
  }
  const known = words.data.filter((w) => w.known).length
  const waiting = words.data.filter((w) => !w.started).length
  const tabs = [
    { show: undefined, name: t('All'), count: words.data.length },
    { show: 'learning', name: t('Learning'), count: words.data.length - known - waiting },
    { show: 'known', name: t('Known|words'), count: known },
    ...(waiting || filter.show === 'waiting' ? [{ show: 'waiting', name: t('New'), count: waiting } as const] : []),
  ] as const
  const text = filter.q?.trim().toLowerCase() ?? ''
  const found = words.data.filter((w) =>
    (!filter.show || stage(w) === filter.show) && (w.term.toLowerCase().includes(text) || w.meaning.toLowerCase().includes(text)))
  if (filter.sort === 'new') found.sort((a, b) => b.addedAt.localeCompare(a.addedAt))

  return (
    <main className="stack">
      <div>
        <h1>{t('My words')}</h1>
        <p>{t('The marker grows as a word sticks. If you have a teacher, they only see the ones on your group’s lists.')}</p>
      </div>
      {start}
      <div className="tabs" role="group" aria-label={t('Show')}>
        {tabs.map((tab) => (
          <button key={tab.name} type="button" aria-pressed={filter.show === tab.show} onClick={() => change({ show: tab.show })}>
            <strong>{tab.count}</strong>{tab.name}
          </button>
        ))}
      </div>
      <div className="filters">
        <label>
          <span className="sr">{t('Search your words')}</span>
          <input type="search" placeholder={t('Search')} defaultValue={filter.q} onChange={(e) => change({ q: e.target.value || undefined })} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </label>
        <label>
          <span className="sr">{t('Order')}</span>
          <select value={filter.sort ?? ''} onChange={(e) => change({ sort: e.target.value === 'new' ? 'new' : undefined })}>
            <option value="">{t('A to Z')}</option>
            <option value="new">{t('Newest first')}</option>
          </select>
        </label>
      </div>
      {found.length === 0 && <p role="status">{text ? t('None of these words match “{text}”.', { text: filter.q! }) : t('No words here yet.')}</p>}
      <ul className="cards">
        {found.slice(0, shown).map((word) => <Word key={word.id ?? `${word.wordId} ${word.synsetId}`} word={word} />)}
      </ul>
      {found.length > shown && <button type="button" onClick={() => setShown(shown + PAGE)}><Icon name="plus" />{t('Show more ({n} left)', { n: found.length - shown })}</button>}
    </main>
  )
}

const stage = (word: MyWord) => (word.known ? 'known' : word.started ? 'learning' : 'waiting')
const STAGES = { known: 'Known', learning: 'Learning', waiting: 'Not started' } as const

function Word({ word }: { word: MyWord }) {
  const amount = word.known ? 1 : Math.min(0.9, word.days / KNOWN_AFTER)
  const content = (
    <>
      <span className="lemma"><span className="marked" style={{ '--amount': amount } as CSSProperties}>{word.term}</span></span>
      {word.pos && <span className="pos">{posName(word.pos)}</span>}
      <span className="gloss">{word.meaning}</span>
      <span className={word.known ? 'tag known' : 'tag'}>
        <Icon name={word.known ? 'check' : word.started ? 'repeat' : 'plus'} size={16} />{t(STAGES[stage(word)])}{word.dueAt && `, ${comesBack(word.dueAt)}`}
      </span>
      {!word.own && <span className="tag from-group"><Icon name="people" size={16} />{t('Group')}</span>}
    </>
  )
  return <li>{word.wordId ? <Link to="/words/$wordId" params={{ wordId: word.wordId }}>{content}</Link> : <div>{content}</div>}</li>
}
