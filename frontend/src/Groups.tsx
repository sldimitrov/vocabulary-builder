import { Link } from '@tanstack/react-router'
import { useId, useState, type SubmitEvent } from 'react'
import { Icon } from './Icon.tsx'
import { JoinCode } from './JoinCode.tsx'
import { t, tx } from './lib/i18n.ts'
import { today } from './lib/dates.ts'
import { currentList, daysThisWeek, regularMistakes } from './lib/progress.ts'
import { useCreateGroup, useGroupProgress, useGroups, useJoinGroup, useLists, type Group } from './lib/queries.ts'
import { Lists } from './Lists.tsx'
import { Failed } from './Status.tsx'
import { TeacherSees } from './TeacherSees.tsx'

export function Groups({ userId, isTeacher }: { userId: string; isTeacher: boolean }) {
  const groups = useGroups(userId)
  const [adding, setAdding] = useState<'join' | 'teach' | null>(null)
  const [note, setNote] = useState('')

  if (!groups.data) return <Failed retry={() => groups.refetch()}>{t('We couldn’t load your groups.')}</Failed>
  const done = (message: string) => {
    setAdding(null)
    setNote(message)
  }
  const open = (which: 'join' | 'teach') => {
    setNote('')
    setAdding(adding === which ? null : which)
  }
  return (
    <section className="section" aria-labelledby="groups-title">
      <div className="groups-head">
        <h2 id="groups-title">{t('Your groups')}</h2>
        <div className="buttons">
          {isTeacher && <button type="button" className="primary" aria-expanded={adding === 'teach'} onClick={() => open('teach')}><Icon name="plus" />{t('Create a group')}</button>}
          <button type="button" className={isTeacher ? 'quiet' : ''} aria-expanded={adding === 'join'} onClick={() => open('join')}><Icon name="people" />{isTeacher ? t('Join with a code') : t('Join a group')}</button>
        </div>
      </div>
      <p role="status" hidden={!note}>{note}</p>
      {adding === 'join' && <JoinGroup groups={groups.data} onDone={done} />}
      {adding === 'teach' && <CreateGroup onDone={done} />}
      {groups.data.length === 0 && (isTeacher
        ? <p>{t('Create your first group, then send your students its code.')}</p>
        : <p>{tx('You’re not in a group yet. Join one with your teacher’s code. If you teach, {link}.', { link: <Link to="/profile">{t('switch to teacher in your profile')}</Link> })}</p>
      )}
      {groups.data.length > 0 && <ul className="groups">{groups.data.map((group) => <GroupCard key={group.id} group={group} />)}</ul>}
      {isTeacher && <p><Link to="/guide">{t('Guide for teachers')}</Link></p>}
    </section>
  )
}

/** What people opened or closed, so it's still like that when they come back to Home. */
const folds = new Map<string, boolean>()

/** Closed at first, so all groups can be seen at a glance. */
function GroupCard({ group }: { group: Group }) {
  const [open, setOpen] = useState(folds.get(group.id) ?? false)
  const listsId = useId()
  const toggle = () => {
    folds.set(group.id, !open)
    setOpen(!open)
  }
  return (
    <li className="panel">
      <div className="group-head">
        <span className="badge"><Icon name={group.teaching ? 'teach' : 'people'} size={24} /></span>
        <div>
          <h3><Link to="/groups/$groupId" params={{ groupId: group.id }}>{group.name}</Link></h3>
          <p>
            {!group.teaching ? t('Your teacher: {names}', { names: group.teachers.join(', ') })
              : group.students.length === 0 ? t('No students yet')
              : group.students.length === 1 ? t('1 student') : t('{n} students', { n: group.students.length })}
          </p>
        </div>
      </div>
      {group.teaching && group.students.length > 0 && <Overview group={group} />}
      <div id={listsId} hidden={!open}>{open && <Lists group={group} />}</div>
      <div>
        <button type="button" aria-expanded={open} aria-controls={listsId} onClick={toggle}>
          <Icon name={open ? 'up' : 'down'} />{open ? t('Hide the lists') : t('Show the lists')}<span className="sr">: {group.name}</span>
        </button>
      </div>
      {group.teaching && group.students.length === 0 && (
        <>
          <p>{t('Send your students this code, and they’ll appear here once they join.')}</p>
          <JoinCode code={group.joinCode} />
        </>
      )}
    </li>
  )
}

/** For the teacher, also while the card is closed. The group's own page has the details. */
function Overview({ group }: { group: Group }) {
  const { data } = useGroupProgress(group.id)
  const lists = useLists(group.id).data
  if (!data || !lists) return null // the group's page says what's wrong
  const now = currentList(lists, data.students, today())
  const practised = data.students.filter((student) => daysThisWeek(student, today()) > 0).length
  const mistakes = regularMistakes(data).length
  return (
    <ul className="overview">
      <li><Icon name="calendar" />{t('Practised in the last 7 days: {n} of {total}', { n: practised, total: data.students.length })}</li>
      {now && <li><Icon name="list" /><span><b>{now.list.title}</b><small>{t('On average {n} of {total} words started', { n: now.started, total: now.list.keys.length })}</small></span></li>}
      <li><Icon name={mistakes ? 'repeat' : 'check'} />{mistakes ? t('Words to go over: {n}', { n: mistakes }) : t('No regular mistakes')}</li>
    </ul>
  )
}

function JoinGroup({ groups, onDone }: { groups: Group[]; onDone: (note: string) => void }) {
  const join = useJoinGroup()

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    join.mutate(String(new FormData(event.currentTarget).get('code')), {
      onSuccess: (joined) => onDone(t(groups.some((g) => g.id === joined.id) ? 'You’re already in {group}.' : 'You joined {group}.', { group: joined.name })),
    })
  }

  return (
    <form className="panel narrow" onSubmit={submit}>
      <label>
        {t('Code from your teacher')}
        <input name="code" required autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCD-2345" />
      </label>
      {join.isError && (
        <p className="error" role="alert">
          {join.error.message === 'No group has that code' ? t('No group has that code. Check it with your teacher.') : t('We couldn’t join the group. Try again.')}
        </p>
      )}
      <TeacherSees />
      <button type="submit" className="primary" disabled={join.isPending}><Icon name="check" />{t('Join group')}</button>
    </form>
  )
}

function CreateGroup({ onDone }: { onDone: (note: string) => void }) {
  const create = useCreateGroup()

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    create.mutate(String(new FormData(event.currentTarget).get('name')), { onSuccess: (group) => onDone(t('You created {group}.', { group: group.name })) })
  }

  return (
    <form className="panel narrow" onSubmit={submit}>
      <label>
        {t('Group name')}
        <input name="name" required autoFocus maxLength={80} pattern=".*\S.*" title={t('Enter a name')} autoComplete="off" placeholder={t('Tuesday evening')} />
        <small>{t('For a one-to-one student, use their name.')}</small>
      </label>
      {create.isError && <p className="error" role="alert">{t('We couldn’t create the group. Try again.')}</p>}
      <button type="submit" className="primary" disabled={create.isPending}><Icon name="plus" />{t('Create group')}</button>
    </form>
  )
}
