import { Link } from '@tanstack/react-router'
import { useState, type SubmitEvent } from 'react'
import { Icon } from './Icon.tsx'
import { monthOf } from './lib/dates.ts'
import { useGroups, useMyWords, useProfile, useRename, useRewards } from './lib/queries.ts'
import { supabase } from './lib/supabase.ts'
import { RankBar } from './Rewards.tsx'
import { Dots, Failed, Loader } from './Status.tsx'

export function Profile({ userId }: { userId: string }) {
  const profile = useProfile(userId)

  if (profile.isPending) return <main><Loader /></main>
  if (profile.isError) return <main><Failed retry={() => profile.refetch()}>We couldn’t load your profile.</Failed></main>

  const { name, email, since } = profile.data
  return (
    <main className="stack profile">
      <header className="who">
        <span className="avatar" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>
        <div>
          <h1>{name}</h1>
          <p>Learning here since {monthOf(since)}</p>
        </div>
      </header>
      <Numbers userId={userId} />
      <Rank userId={userId} />
      <MyGroups userId={userId} />
      <Rename userId={userId} name={name} />
      <section className="panel" aria-labelledby="account-title">
        <h2 id="account-title">Account</h2>
        <p>You sign in as <strong>{email}</strong>. Nobody else in the app can see this address.</p>
        <div>
          {/* 'local' keeps their other devices signed in */}
          <button type="button" onClick={() => supabase.auth.signOut({ scope: 'local' })}><Icon name="exit" />Sign out</button>
        </div>
        <div className="note">
          <h3><Icon name="bin" />Deleting your account</h3>
          <p>You’ll be able to delete your account here, along with your words, answers and scores. That isn’t ready yet.</p>
        </div>
      </section>
    </main>
  )
}

function Numbers({ userId }: { userId: string }) {
  const words = useMyWords(userId)
  if (words.isPending) return <Dots label="Loading your words" />
  if (words.isError) return <Failed retry={() => words.refetch()}>We couldn’t load your words.</Failed>
  const known = words.data.filter((w) => w.known).length
  return (
    <section aria-label="Your words" className="numbers">
      <Link to="/my-words" search={{ show: 'known' }}><Icon name="check" size={24} /><strong>{known}</strong>known</Link>
      <Link to="/my-words" search={{ show: 'learning' }}><Icon name="repeat" size={24} /><strong>{words.data.length - known}</strong>learning</Link>
    </section>
  )
}

function Rank({ userId }: { userId: string }) {
  const { rewards } = useRewards(userId)
  if (!rewards) return null
  return (
    <section className="panel" aria-label="Your rank">
      <RankBar rewards={rewards} />
      <div><Link to="/stamps" className="button"><Icon name="stamp" />Your stamps</Link></div>
    </section>
  )
}

function MyGroups({ userId }: { userId: string }) {
  const groups = useGroups(userId)
  if (!groups.data?.length) return null
  return (
    <section className="panel" aria-labelledby="my-groups-title">
      <h2 id="my-groups-title">Groups</h2>
      <ul className="rows">
        {groups.data.map((group) => (
          <li key={group.id}>
            <Link to="/groups/$groupId" params={{ groupId: group.id }}>
              <Icon name={group.teaching ? 'teach' : 'people'} />
              <span>{group.name}</span>
              <small>{group.teaching ? 'You teach' : 'You learn'}</small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Rename({ userId, name }: { userId: string; name: string }) {
  const rename = useRename(userId)
  const [text, setText] = useState(name)

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    rename.mutate(text.trim(), { onSuccess: () => setText(text.trim()) })
  }
  return (
    <form className="panel" onSubmit={submit}>
      <h2>Your name</h2>
      <label>
        Name
        <input value={text} onChange={(e) => { setText(e.target.value); rename.reset() }} autoComplete="name" required maxLength={60} pattern=".*\S.*" title="Enter your name" />
        <small>Your teachers and students see this.</small>
      </label>
      {rename.isError && <p className="error" role="alert">We couldn’t save your name. Try again.</p>}
      <div className="buttons">
        <button type="submit" className="primary" disabled={rename.isPending || text.trim() === name}><Icon name="check" />Save name</button>
        <span role="status">{rename.isSuccess && 'Saved'}</span>
      </div>
    </form>
  )
}
