import { useState, type SubmitEvent } from 'react'
import { useCreateGroup, useGroups, useJoinGroup, type Group } from './lib/queries.ts'

export function Groups({ userId }: { userId: string }) {
  const groups = useGroups(userId)

  return (
    <>
      <section className="groups" aria-labelledby="groups-title">
        <h2 id="groups-title">Your groups</h2>
        {groups.isPending && <p role="status">Loading your groups…</p>}
        {groups.isError && (
          <p className="error" role="alert">
            We couldn’t load your groups. <button type="button" className="link" onClick={() => groups.refetch()}>Try again</button>
          </p>
        )}
        {groups.data?.length === 0 && <p>You’re not in a group yet. Join one with your teacher’s code, or create your own to teach.</p>}
        {groups.data && groups.data.length > 0 && (
          <ul>{groups.data.map((group) => <GroupCard key={group.id} group={group} />)}</ul>
        )}
      </section>

      <div className="forms">
        <JoinGroup groups={groups.data ?? []} />
        <CreateGroup />
      </div>
    </>
  )
}

function GroupCard({ group }: { group: Group }) {
  if (!group.teaching) {
    return (
      <li className="panel">
        <h3>{group.name}</h3>
        <p>Your teacher: {group.teachers.join(', ')}</p>
      </li>
    )
  }
  return (
    <li className="panel">
      <h3>{group.name}</h3>
      <JoinCode code={group.joinCode} />
      {group.students.length === 0 ? (
        <p>No students yet. Send them this code, and they’ll appear here once they join.</p>
      ) : (
        <div>
          <p>{group.students.length === 1 ? '1 student' : `${group.students.length} students`}</p>
          <ul className="names">{group.students.map((s) => <li key={s.id}>{s.name}</li>)}</ul>
        </div>
      )}
    </li>
  )
}

function JoinCode({ code }: { code: string }) {
  const [note, setNote] = useState('')
  const readable = `${code.slice(0, 4)}-${code.slice(4)}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(readable)
      setNote('Copied')
    } catch {
      setNote('Copying didn’t work. Select the code instead.')
    }
  }

  return (
    <div className="code">
      <span>Join code</span>
      <strong>{readable}</strong>
      <button type="button" onClick={copy}>Copy</button>
      <span role="status">{note}</span>
    </div>
  )
}

function JoinGroup({ groups }: { groups: Group[] }) {
  const join = useJoinGroup()
  const [note, setNote] = useState('')

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    setNote('')
    join.mutate(String(new FormData(form).get('code')), {
      onSuccess: (joined) => {
        form.reset()
        setNote(groups.some((g) => g.id === joined.id) ? `You’re already in ${joined.name}.` : `You joined ${joined.name}.`)
      },
    })
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2>Join a group</h2>
      <label>
        Code from your teacher
        <input name="code" required autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCD-2345" />
      </label>
      {join.isError && (
        <p className="error" role="alert">
          {join.error.message === 'No group has that code' ? 'No group has that code. Check it with your teacher.' : 'We couldn’t join the group. Try again.'}
        </p>
      )}
      <p role="status" hidden={!note}>{note}</p>
      <button type="submit" disabled={join.isPending}>Join group</button>
    </form>
  )
}

function CreateGroup() {
  const create = useCreateGroup()

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    create.mutate(String(new FormData(form).get('name')), { onSuccess: () => form.reset() })
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2>Teach a group</h2>
      <label>
        Group name
        <input name="name" required maxLength={80} pattern=".*\S.*" title="Enter a name" autoComplete="off" placeholder="Tuesday evening" />
        <small>For a one-to-one student, use their name.</small>
      </label>
      {create.isError && <p className="error" role="alert">We couldn’t create the group. Try again.</p>}
      <button type="submit" disabled={create.isPending}>Create group</button>
    </form>
  )
}
