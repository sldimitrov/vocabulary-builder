import { Link } from '@tanstack/react-router'
import { useState, type SubmitEvent } from 'react'
import { Icon } from './Icon.tsx'
import { JoinCode } from './JoinCode.tsx'
import { useCreateGroup, useGroups, useJoinGroup, type Group } from './lib/queries.ts'
import { Lists } from './Lists.tsx'
import { Failed } from './Status.tsx'
import { TeacherSees } from './TeacherSees.tsx'

export function Groups({ userId, isTeacher }: { userId: string; isTeacher: boolean }) {
  const groups = useGroups(userId)
  const [adding, setAdding] = useState<'join' | 'teach' | null>(null)
  const [note, setNote] = useState('')

  if (!groups.data) return <Failed retry={() => groups.refetch()}>We couldn’t load your groups.</Failed>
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
      <h2 id="groups-title">Your groups</h2>
      {groups.data.length === 0 && (isTeacher
        ? <p>Create your first group, then send your students its code.</p>
        : <p>You’re not in a group yet. Join one with your teacher’s code. If you teach, <Link to="/profile">switch to teacher in your profile</Link>.</p>
      )}
      {groups.data.length > 0 && <ul className="groups">{groups.data.map((group) => <GroupCard key={group.id} group={group} />)}</ul>}
      <div className="buttons">
        {isTeacher && <button type="button" aria-expanded={adding === 'teach'} onClick={() => open('teach')}><Icon name="teach" />Create a group</button>}
        <button type="button" aria-expanded={adding === 'join'} onClick={() => open('join')}><Icon name="people" />Join a group</button>
        {isTeacher && <Link to="/guide">Guide for teachers</Link>}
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
            {!group.teaching ? `Your teacher: ${group.teachers.join(', ')}`
              : group.students.length === 0 ? 'No students yet'
              : group.students.length === 1 ? '1 student' : `${group.students.length} students`}
          </p>
        </div>
      </div>
      <Lists group={group} />
      {group.teaching && group.students.length === 0 && (
        <>
          <p>Send your students this code, and they’ll appear here once they join.</p>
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
      onSuccess: (joined) => onDone(groups.some((g) => g.id === joined.id) ? `You’re already in ${joined.name}.` : `You joined ${joined.name}.`),
    })
  }

  return (
    <form className="panel narrow" onSubmit={submit}>
      <label>
        Code from your teacher
        <input name="code" required autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCD-2345" />
      </label>
      {join.isError && (
        <p className="error" role="alert">
          {join.error.message === 'No group has that code' ? 'No group has that code. Check it with your teacher.' : 'We couldn’t join the group. Try again.'}
        </p>
      )}
      <TeacherSees />
      <button type="submit" className="primary" disabled={join.isPending}><Icon name="check" />Join group</button>
    </form>
  )
}

function CreateGroup({ onDone }: { onDone: (note: string) => void }) {
  const create = useCreateGroup()

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    create.mutate(String(new FormData(event.currentTarget).get('name')), { onSuccess: (group) => onDone(`You created ${group.name}.`) })
  }

  return (
    <form className="panel narrow" onSubmit={submit}>
      <label>
        Group name
        <input name="name" required autoFocus maxLength={80} pattern=".*\S.*" title="Enter a name" autoComplete="off" placeholder="Tuesday evening" />
        <small>For a one-to-one student, use their name.</small>
      </label>
      {create.isError && <p className="error" role="alert">We couldn’t create the group. Try again.</p>}
      <button type="submit" className="primary" disabled={create.isPending}><Icon name="plus" />Create group</button>
    </form>
  )
}
