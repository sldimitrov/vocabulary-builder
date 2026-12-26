import { Link } from '@tanstack/react-router'
import { useState, type CSSProperties } from 'react'
import { Icon } from './Icon.tsx'
import { comesBack } from './lib/dates.ts'
import { useMyWords, type MyWord } from './lib/queries.ts'
import { posName } from './lib/words.ts'
import { Failed, Loader } from './Status.tsx'

/** What's being looked at. It lives in the address. */
export type WordFilter = { q?: string; show?: 'learning' | 'known'; sort?: 'new' }

const PAGE = 60
/** A word is known once it survives a gap of this many days. */
const KNOWN_AFTER = 21

export function MyWords({ userId, filter, onFilter }: { userId: string; filter: WordFilter; onFilter: (filter: WordFilter) => void }) {
  const words = useMyWords(userId)
  const [shown, setShown] = useState(PAGE)

  if (words.isPending) return <main><Loader /></main>
  if (words.isError) return <main><Failed retry={() => words.refetch()}>We couldn’t load your words.</Failed></main>
  if (words.data.length === 0) {
    return (
      <main className="empty">
        <span className="badge"><Icon name="bookmark" size={32} /></span>
        <h1>Your words will be here</h1>
        <p>Every word you practise is kept on this page, so you can see how many you’ve learned and look them up again.</p>
        <Link to="/" className="button primary"><Icon name="home" />Go to Home</Link>
      </main>
    )
  }

  const change = (next: WordFilter) => {
    setShown(PAGE)
    onFilter({ ...filter, ...next })
  }
  const known = words.data.filter((w) => w.known).length
  const tabs = [
    { show: undefined, name: 'All', count: words.data.length },
    { show: 'learning', name: 'Learning', count: words.data.length - known },
    { show: 'known', name: 'Known', count: known },
  ] as const
  const text = filter.q?.trim().toLowerCase() ?? ''
  const found = words.data.filter((w) =>
    (!filter.show || w.known === (filter.show === 'known')) && (w.term.toLowerCase().includes(text) || w.meaning.toLowerCase().includes(text)))
  if (filter.sort === 'new') found.sort((a, b) => b.addedAt.localeCompare(a.addedAt))

  return (
    <main className="stack">
      <div>
        <h1>My words</h1>
        <p>The marker grows as a word sticks.</p>
      </div>
      <div className="tabs" role="group" aria-label="Show">
        {tabs.map((tab) => (
          <button key={tab.name} type="button" aria-pressed={filter.show === tab.show} onClick={() => change({ show: tab.show })}>
            <strong>{tab.count}</strong>{tab.name}
          </button>
        ))}
      </div>
      <div className="filters">
        <label>
          <span className="sr">Search your words</span>
          <input type="search" placeholder="Search" defaultValue={filter.q} onChange={(e) => change({ q: e.target.value || undefined })} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </label>
        <label>
          <span className="sr">Order</span>
          <select value={filter.sort ?? ''} onChange={(e) => change({ sort: e.target.value === 'new' ? 'new' : undefined })}>
            <option value="">A to Z</option>
            <option value="new">Newest first</option>
          </select>
        </label>
      </div>
      {found.length === 0 && <p role="status">{text ? `None of these words match “${filter.q}”.` : 'No words here yet.'}</p>}
      <ul className="cards">
        {found.slice(0, shown).map((word) => <Word key={word.id} word={word} />)}
      </ul>
      {found.length > shown && <button type="button" onClick={() => setShown(shown + PAGE)}><Icon name="plus" />Show more ({found.length - shown} left)</button>}
    </main>
  )
}

function Word({ word }: { word: MyWord }) {
  const amount = word.known ? 1 : Math.min(0.9, word.days / KNOWN_AFTER)
  const content = (
    <>
      <span className="lemma"><span className="marked" style={{ '--amount': amount } as CSSProperties}>{word.term}</span></span>
      {word.pos && <span className="pos">{posName(word.pos)}</span>}
      <span className="gloss">{word.meaning}</span>
      <span className={word.known ? 'tag known' : 'tag'}>
        <Icon name={word.known ? 'check' : 'repeat'} size={16} />{word.known ? 'Known' : 'Learning'}, {comesBack(word.dueAt)}
      </span>
    </>
  )
  return <li>{word.wordId ? <Link to="/words/$wordId" params={{ wordId: word.wordId }}>{content}</Link> : <div>{content}</div>}</li>
}
