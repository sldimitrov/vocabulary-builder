import { Link } from '@tanstack/react-router'
import { useMemo, useState, type ClipboardEvent, type SubmitEvent } from 'react'
import { Icon } from './Icon.tsx'
import { t, type Text } from './lib/i18n.ts'
import { MAX_TITLE, readPaste, tableText, type Pasted, type Skipped } from './lib/paste.ts'
import { useGroups, useImportLists } from './lib/queries.ts'
import { wordCount } from './lib/words.ts'
import { Failed, Loader } from './Status.tsx'

/** Where a teacher pastes a word table and checks it before it becomes lists. */
export function ImportPage({ groupId, userId, onDone }: { groupId: string; userId: string; onDone: () => void }) {
  const groups = useGroups(userId)
  const group = groups.data?.find((g) => g.id === groupId && g.teaching)
  const [text, setText] = useState('')
  const pasted = useMemo(() => readPaste(text), [text])

  if (groups.isPending) return <main><Loader /></main>
  if (groups.isError) {
    return (
      <main>
        <Failed retry={() => groups.refetch()}>{t('We couldn’t load this group.')}</Failed>
      </main>
    )
  }
  if (!group) {
    return (
      <main>
        <h1>{t('Only the group’s teacher can add lists')}</h1>
        <p><Link to="/">{t('Go to Home')}</Link></p>
      </main>
    )
  }

  // The text version of a copied table often loses its columns, so use the table itself when there is one.
  const paste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const table = tableText(event.clipboardData.getData('text/html'))
    if (!table) return
    event.preventDefault()
    const { value, selectionStart, selectionEnd } = event.currentTarget
    setText(value.slice(0, selectionStart) + table + value.slice(selectionEnd))
  }

  return (
    <main className="stack list">
      <div>
        <p><Link to="/groups/$groupId" params={{ groupId }} className="up"><Icon name="back" />{group.name}</Link></p>
        <h1>{t('Paste a word table')}</h1>
        <p>{t('Copy it from Word, Excel, Google Docs or a PDF: the English word, then its translation or meaning. Each heading starts a new list.')}</p>
      </div>
      <label>
        {t('Your words')}
        <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} onPaste={paste} autoFocus spellCheck={false}
          placeholder={'Weather\nrain\tдъжд\nsnow\tсняг'} />
      </label>
      {text.trim() && (pasted.topics.length > 0
        ? <Preview key={text} pasted={pasted} groupId={groupId} onDone={onDone} />
        : <p role="status">{t('We couldn’t find pairs of words in this. Put each word and its translation on one line, with a tab or a dash between them.')}</p>)}
    </main>
  )
}

function Preview({ pasted: { topics, skipped }, groupId, onDone }: { pasted: Pasted; groupId: string; onDone: () => void }) {
  const create = useImportLists(groupId)
  const [titles, setTitles] = useState(topics.map((t) => t.title))
  const [chosen, setChosen] = useState(topics.map(() => true))
  const picked = topics.map((topic, i) => ({ ...topic, title: titles[i]!.trim() })).filter((_, i) => chosen[i])
  const words = picked.reduce((sum, topic) => sum + topic.words.length, 0)
  const all = chosen.every(Boolean)
  const replace = <T,>(items: T[], at: number, item: T) => items.map((old, i) => (i === at ? item : old))

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    create.mutate(picked, { onSuccess: onDone })
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div>
        <h2>{t('Check your lists')}</h2>
        <p>{t('Open a few and see that each word is next to the right meaning. Your students see the lists as soon as you create them, and get 5 new words in each session.')}</p>
      </div>
      {topics.length > 1 && (
        <div className="buttons">
          <button type="button" onClick={() => setChosen(topics.map(() => !all))}>{all ? t('Untick all') : t('Tick all')}</button>
        </div>
      )}
      <ul className="topics">
        {topics.map((topic, i) => (
          <li key={i} className={chosen[i] ? '' : 'off'}>
            <div className="topic">
              <input type="checkbox" checked={chosen[i]} aria-label={t('Create the list {title}', { title: titles[i]! })} onChange={(e) => setChosen(replace(chosen, i, e.target.checked))} />
              <input aria-label={t('Title of the list')} placeholder={t('Title of the list')} required={chosen[i]} maxLength={MAX_TITLE} pattern=".*\S.*" title={t('Enter a title')} autoComplete="off"
                value={titles[i]} onChange={(e) => setTitles(replace(titles, i, e.target.value))} />
            </div>
            <details>
              <summary>{wordCount(topic.words.length)}</summary>
              <ul className="pairs">
                {topic.words.map((word) => <li key={`${word.term} ${word.explanation}`}><b>{word.term}</b><span>{word.explanation}</span></li>)}
              </ul>
            </details>
          </li>
        ))}
      </ul>
      {skipped.length > 0 && <LeftOut skipped={skipped} />}
      {create.isError && <p className="error" role="alert">{t('We couldn’t create the lists, so nothing was added. Try again.')}</p>}
      <div className="buttons">
        <button type="submit" className="primary" disabled={create.isPending || picked.length === 0}>
          <Icon name="plus" />{t('Create {lists} with {words}', { lists: picked.length === 1 ? t('1 list') : t('{n} lists', { n: picked.length }), words: wordCount(words) })}
        </button>
      </div>
    </form>
  )
}

const WHY: Record<Skipped['why'], Text> = {
  forms: 'Word forms, such as “go – went”. Practice can’t ask about these yet.',
  long: 'Too long. A word can have 80 characters, and its meaning 300.',
  unread: 'Lines without a pair of words',
}

function LeftOut({ skipped }: { skipped: Skipped[] }) {
  const reasons = (Object.keys(WHY) as Skipped['why'][]).filter((why) => skipped.some((s) => s.why === why))
  return (
    <details>
      <summary>{skipped.length === 1 ? t('1 line left out') : t('{n} lines left out', { n: skipped.length })}</summary>
      <div className="stack">
        {reasons.map((why) => (
          <div key={why}>
            <h3>{t(WHY[why])}</h3>
            <ul>{skipped.filter((s) => s.why === why).map((s, i) => <li key={i}>{s.line}</li>)}</ul>
          </div>
        ))}
      </div>
    </details>
  )
}
