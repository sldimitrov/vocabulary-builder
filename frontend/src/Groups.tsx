import { Link } from '@tanstack/react-router'
import { useState, type SubmitEvent } from 'react'
import { Icon } from './Icon.tsx'
import { JoinCode } from './JoinCode.tsx'
import { t, tx } from './lib/i18n.ts'
import { useCreateGroup, useGroups, useJoinGroup, type Group } from './lib/queries.ts'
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
      <h2 id="groups-title">{t('Your groups')}</h2>
      {groups.data.length === 0 && (isTeacher
        ? <p>{t('Create your first group, then send your students its code.')}</p>
        : <p>{tx('You’re not in a group yet. Join one with your teacher’s code. If you teach, {link}.', { link: <Link to="/profile">{t('switch to teacher in your profile')}</Link> })}</p>
      )}
      {groups.data.length > 0 && <ul className="groups">{groups.data.map((group) => <GroupCard key={group.id} group={group} />)}</ul>}
      <div className="buttons">
        {isTeacher && <button type="button" aria-expanded={adding === 'teach'} onClick={() => open('teach')}><Icon name="teach" />{t('Create a group')}</button>}
        <button type="button" aria-expanded={adding === 'join'} onClick={() => open('join')}><Icon name="people" />{t('Join a group')}</button>
        {isTeacher && <Link to="/guide">{t('Guide for teachers')}</Link>}
      </div>
      <p role="status" hidden={!note}>{note}</p>
      {adding === 'join' && <JoinGroup groups={groups.data} onDone={done} />}
      {adding === 'teach' && <CreateGroup onDone={done} />}
    </section>
  )
}

function GroupCard({ group }: { group: Group }) {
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
      <Lists group={group} />
      {group.teaching && group.students.length === 0 && (
        <>
          <p>{t('Send your students this code, and they’ll appear here once they join.')}</p>
          <JoinCode code={group.joinCode} />
        </>
      )}
    </li>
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
