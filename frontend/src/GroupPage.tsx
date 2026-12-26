import { Link } from '@tanstack/react-router'
import type { SubmitEvent } from 'react'
import { RegularMistakes, StudentsProgress } from './GroupProgress.tsx'
import { LeaveGroup, RenameGroup } from './GroupSettings.tsx'
import { JoinCode } from './JoinCode.tsx'
import { useCreateList, useGroups } from './lib/queries.ts'
import { ListFields } from './ListFields.tsx'
import { Lists } from './Lists.tsx'
import { Icon } from './Icon.tsx'
import { Failed, Loader } from './Status.tsx'
import { TeacherSees } from './TeacherSees.tsx'

export function GroupPage({ id, userId, openList, onLeft }: { id: string; userId: string; openList: (id: string) => void; onLeft: () => void }) {
  const groups = useGroups(userId)
  const group = groups.data?.find((g) => g.id === id)

  if (groups.isPending) return <main><Loader /></main>
  if (groups.isError) {
    return (
      <main>
        <Failed retry={() => groups.refetch()}>We couldn’t load this group.</Failed>
      </main>
    )
  }
  if (!group) {
    return (
      <main>
        <h1>You’re not in this group</h1>
        <p>Ask your teacher for the code, then join from <Link to="/">Home</Link>.</p>
      </main>
    )
  }

  return (
    <main className="stack">
      <div>
        <h1>{group.name}</h1>
        {!group.teaching && <p>Your teacher: {group.teachers.join(', ')}</p>}
      </div>
      {group.teaching && group.students.length > 0 && (
        <section className="panel" aria-labelledby="students-title">
          <h2 id="students-title"><Icon name="people" />Practice this week</h2>
          <StudentsProgress group={group} />
        </section>
      )}
      <section className="stack" aria-labelledby="lists-title">
        <h2 id="lists-title">Word lists</h2>
        <Lists group={group} />
      </section>
      {group.teaching && group.students.length > 0 && <RegularMistakes group={group} />}
      {!group.teaching && <TeacherSees />}
      {group.teaching && (
        <div className="forms">
          <NewList groupId={group.id} openList={openList} />
          <section className="panel" aria-labelledby="invite-title">
            <h2 id="invite-title"><Icon name="people" />Invite students</h2>
            <JoinCode code={group.joinCode} />
            <p>{group.students.length === 0 && 'No students yet. '}Send them this code, and they’ll appear here once they join.</p>
          </section>
        </div>
      )}
      {group.teaching ? <RenameGroup key={group.id} group={group} /> : <LeaveGroup key={group.id} group={group} userId={userId} onDone={onLeft} />}
    </main>
  )
}

function NewList({ groupId, openList }: { groupId: string; openList: (id: string) => void }) {
  const create = useCreateList(groupId)

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    create.mutate({ title: String(form.get('title')).trim(), dueOn: String(form.get('dueOn')) || null }, { onSuccess: (list) => openList(list.id) })
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2><Icon name="list" />New list</h2>
      <ListFields />
      {create.isError && <p className="error" role="alert">We couldn’t create the list. Try again.</p>}
      <button type="submit" className="primary" disabled={create.isPending}><Icon name="plus" />Create and add words</button>
      <Link to="/groups/$groupId/import" params={{ groupId }} className="button"><Icon name="list" />Paste a word table</Link>
    </form>
  )
}
