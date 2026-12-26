import { Link } from '@tanstack/react-router'
import type { SubmitEvent } from 'react'
import { JoinCode } from './JoinCode.tsx'
import { useCreateList, useGroups } from './lib/queries.ts'
import { ListFields } from './ListFields.tsx'
import { Lists } from './Lists.tsx'

export function GroupPage({ id, userId, openList }: { id: string; userId: string; openList: (id: string) => void }) {
  const groups = useGroups(userId)
  const group = groups.data?.find((g) => g.id === id)

  if (groups.isPending) return <main><p role="status">Loading…</p></main>
  if (groups.isError) {
    return (
      <main>
        <p className="error" role="alert">
          We couldn’t load this group. <button type="button" className="link" onClick={() => groups.refetch()}>Try again</button>
        </p>
      </main>
    )
  }
  if (!group) {
    return (
      <main>
        <h1>You’re not in this group</h1>
        <p>Ask your teacher for the code, then join from <Link to="/">your groups</Link>.</p>
      </main>
    )
  }

  return (
    <main className="stack">
      <div>
        <h1>{group.name}</h1>
        {!group.teaching && <p>Your teacher: {group.teachers.join(', ')}</p>}
      </div>
      <section className="stack" aria-labelledby="lists-title">
        <h2 id="lists-title">Word lists</h2>
        <Lists group={group} />
      </section>
      {group.teaching && (
        <div className="forms">
          <NewList groupId={group.id} openList={openList} />
          <section className="panel" aria-labelledby="students-title">
            <h2 id="students-title">Students</h2>
            <JoinCode code={group.joinCode} />
            {group.students.length === 0
              ? <p>No students yet. Send them this code, and they’ll appear here once they join.</p>
              : <ul className="names">{group.students.map((s) => <li key={s.id}>{s.name}</li>)}</ul>}
          </section>
        </div>
      )}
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
      <h2>New list</h2>
      <ListFields />
      {create.isError && <p className="error" role="alert">We couldn’t create the list. Try again.</p>}
      <button type="submit" className="primary" disabled={create.isPending}>Create and add words</button>
    </form>
  )
}
