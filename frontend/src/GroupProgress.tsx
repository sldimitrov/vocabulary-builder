// How a group is doing. Only its teacher sees these.
import { Link } from '@tanstack/react-router'
import { Fragment } from 'react'
import { RemoveStudent } from './GroupSettings.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { t, tx, type Text } from './lib/i18n.ts'
import { dayAgo, today, weekday } from './lib/dates.ts'
import {
  STATES, byPractice, daysThisWeek, isReady, lastWeek, readyCount, regularMistakes, stateOf, wordKey,
  type Cell, type GroupWord, type State, type StudentProgress,
} from './lib/progress.ts'
import { useGroupProgress, useGroups, type Group, type WordList } from './lib/queries.ts'
import { Dots, Failed, Loader } from './Status.tsx'

const LABELS: Record<State, { label: Text; icon: IconName | null }> = {
  missing: { label: 'Keeps missing it', icon: 'cross' },
  new: { label: 'Not started', icon: null },
  learning: { label: 'Practising', icon: 'repeat' },
  claimed: { label: 'Says they know it', icon: 'question' },
  ready: { label: 'Ready', icon: 'check' },
  known: { label: 'Known', icon: 'check' },
}

function Mark({ state }: { state: State }) {
  const { icon } = LABELS[state]
  return <span className={`mark ${state}`} aria-hidden="true">{icon && <Icon name={icon} size={18} />}</span>
}

const practisedOn = (n: number) => (n === 1 ? t('Practised on 1 of the last 7 days') : t('Practised on {n} of the last 7 days', { n }))

function Week({ student }: { student: StudentProgress }) {
  const now = today()
  const count = daysThisWeek(student, now)
  return (
    <span className="week" role="img" aria-label={practisedOn(count)}>
      {lastWeek(now).map((day) => <i key={day} className={student.days.includes(day) ? 'on' : ''}>{weekday(day)}</i>)}
    </span>
  )
}

const lastPractised = (student: StudentProgress) => (student.lastDay ? t('Last practised {when}', { when: dayAgo(student.lastDay) }) : t('Hasn’t practised yet'))

/** For the group's page: who practised this week, those who did least first. */
export function StudentsProgress({ group }: { group: Group }) {
  const progress = useGroupProgress(group.id)
  if (progress.isPending) return <Dots label={t('Loading your students')} />
  if (progress.isError) return <Failed retry={() => progress.refetch()}>{t('We couldn’t load how your students are doing.')}</Failed>
  const { students, words } = progress.data
  return (
    <ul className="rows people">
      {[...students].sort(byPractice(today())).map((student) => (
        <li key={student.id}>
          <Link to="/groups/$groupId/students/$studentId" params={{ groupId: group.id, studentId: student.id }}>
            <span>
              {nameOf(group, student.id)}
              <small>{lastPractised(student)}</small>
              {words.length > 0 && <small>{t('{ready} of {total} words ready', { ready: readyCount(student, words), total: words.length })}</small>}
            </span>
            <Week student={student} />
          </Link>
        </li>
      ))}
    </ul>
  )
}

const nameOf = (group: Group, id: string) => group.students.find((s) => s.id === id)?.name ?? t('New student')

function Mistakes({ mistakes }: { mistakes: Cell['mistakes'] }) {
  const chosen = mistakes.filter((m) => !m.typed)
  const typed = mistakes.filter((m) => m.typed)
  const words = (list: Cell['mistakes']) => list.map((m, i) => <Fragment key={m.given}>{i > 0 && ', '}<b>{m.given}</b></Fragment>)
  return (
    <>
      {chosen.length > 0 && <p>{tx('Chose {words} instead', { words: words(chosen) })}</p>}
      {typed.length > 0 && <p>{tx('Wrote {words}', { words: words(typed) })}</p>}
    </>
  )
}

function Word({ word }: { word: GroupWord }) {
  return (
    <span className="lemma">
      {word.wordId ? <Link to="/words/$wordId" params={{ wordId: word.wordId }}>{word.term}</Link> : word.term}
    </span>
  )
}

const mistakeCount = (n: number) => (n === 1 ? t('1 mistake') : t('{n} mistakes', { n }))

/** For the group's page: what to go over in the next lesson. */
export function RegularMistakes({ group }: { group: Group }) {
  const { data } = useGroupProgress(group.id)
  if (!data) return null // StudentsProgress says what's wrong
  const troubles = regularMistakes(data).slice(0, 8)
  return (
    <section className="stack" aria-labelledby="mistakes-title">
      <div>
        <h2 id="mistakes-title">{t('Regular mistakes')}</h2>
        <p>{t('From the last 30 days. A word leaves once they’re ready.')}</p>
      </div>
      {troubles.length === 0 ? <p>{t('None right now.')}</p> : (
        <ul className="troubles">
          {troubles.map(({ word, students, misses, mistakes }) => (
            <li key={word.key}>
              <Word word={word} />
              <p>{mistakeCount(misses)}: {students.map((id) => nameOf(group, id)).join(', ')}</p>
              <Mistakes mistakes={mistakes} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** For a list's page: every word against every student, with the words that need the most work at the top. */
export function ListProgress({ group, list }: { group: Group; list: WordList }) {
  const progress = useGroupProgress(group.id)
  if (progress.isPending) return <Dots label={t('Loading how your students are doing')} />
  if (progress.isError) return <Failed retry={() => progress.refetch()}>{t('We couldn’t load how your students are doing.')}</Failed>

  const students = [...progress.data.students].sort((a, b) => nameOf(group, a.id).localeCompare(nameOf(group, b.id)))
  const words = list.items
    .map((item) => ({ key: wordKey(item), term: item.term }))
    .map((word) => ({ ...word, states: students.map((s) => stateOf(s, word.key)) }))
    .map((word) => ({ ...word, ready: word.states.filter(isReady).length, missing: word.states.filter((s) => s === 'missing').length }))
    .sort((a, b) => a.ready - b.ready || b.missing - a.missing)
  return (
    <section className="stack" aria-labelledby="progress-title">
      <div>
        <h2 id="progress-title">{t('How it’s going')}</h2>
        <p>{t('Ready means right in two kinds of question on two different days. Words that need the most work come first.')}</p>
      </div>
      <Key />
      <div className="chart" tabIndex={0} role="region" aria-labelledby="progress-title">
        <table>
          <thead>
            <tr>
              <th scope="col">{t('Word')}</th>
              {students.map((s) => (
                <th key={s.id} scope="col">
                  <Link to="/groups/$groupId/students/$studentId" params={{ groupId: group.id, studentId: s.id }}>{nameOf(group, s.id)}</Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {words.map((word) => (
              <tr key={word.key}>
                <th scope="row"><span className="lemma">{word.term}</span><small>{t('{ready} of {total} ready', { ready: word.ready, total: students.length })}</small></th>
                {word.states.map((state, i) => (
                  <td key={students[i].id} title={t(LABELS[state].label)}><Mark state={state} /><span className="sr">{t(LABELS[state].label)}</span></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Key() {
  return (
    <ul className="key" aria-label={t('What the marks mean')}>
      {STATES.map((state) => <li key={state}><Mark state={state} />{t(LABELS[state].label)}</li>)}
    </ul>
  )
}

/** One student, for their teacher. */
export function StudentPage({ groupId, studentId, userId, onRemoved }: { groupId: string; studentId: string; userId: string; onRemoved: () => void }) {
  const groups = useGroups(userId)
  const progress = useGroupProgress(groupId)

  if (groups.isPending || progress.isPending) return <main><Loader /></main>
  if (groups.isError || progress.isError) {
    const retry = () => { void groups.refetch(); void progress.refetch() }
    return <main><Failed retry={retry}>{t('We couldn’t load this student.')}</Failed></main>
  }
  const group = groups.data.find((g) => g.id === groupId)
  const student = progress.data?.students.find((s) => s.id === studentId)
  if (!group || !student) {
    return (
      <main>
        <h1>{t('This student isn’t here')}</h1>
        <p>{t('They may have left the group.')} <Link to="/">{t('Go to Home')}</Link></p>
      </main>
    )
  }
  const { words } = progress.data
  const count = daysThisWeek(student, today())
  return (
    <main className="stack list">
      <div>
        <p><Link to="/groups/$groupId" params={{ groupId }} className="up"><Icon name="back" />{group.name}</Link></p>
        <h1>{nameOf(group, studentId)}</h1>
      </div>
      <section className="panel" aria-label={t('Practice')}>
        <Week student={student} />
        <p>{practisedOn(count)}. {count === 0 && `${lastPractised(student)}.`}</p>
        <p>{tx('{count} words on your lists ready', { count: <strong>{t('{n} of {total}', { n: readyCount(student, words), total: words.length })}</strong> })}</p>
      </section>
      {STATES.map((state) => {
        const here = words.filter((w) => stateOf(student, w.key) === state)
        if (here.length === 0) return null
        const cards = (
          <ul className="troubles">
            {here.map((word) => {
              const cell = student.words[word.key]
              return (
                <li key={word.key}>
                  <Word word={word} />
                  {!!cell?.misses && <p>{t('{mistakes} in 30 days', { mistakes: mistakeCount(cell.misses) })}</p>}
                  {cell && <Mistakes mistakes={cell.mistakes} />}
                </li>
              )
            })}
          </ul>
        )
        return (
          <section key={state} className="section" aria-labelledby={`state-${state}`}>
            <h2 id={`state-${state}`} className="state"><Mark state={state} />{t(LABELS[state].label)}<small>{here.length}</small></h2>
            {/* A pasted table can bring hundreds of words that nobody has started. */}
            {state === 'new' && here.length > 12 ? <details><summary>{t('Show the words')}</summary>{cards}</details> : cards}
          </section>
        )
      })}
      <RemoveStudent group={group} student={{ id: studentId, name: nameOf(group, studentId) }} onDone={onRemoved} />
    </main>
  )
}
