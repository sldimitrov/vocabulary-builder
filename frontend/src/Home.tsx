import { Link } from '@tanstack/react-router'
import { Groups } from './Groups.tsx'
import { Icon } from './Icon.tsx'
import { usePracticeSummary } from './lib/practice.ts'
import { useGroups, useProfile, useRewards } from './lib/queries.ts'
import { wordCount } from './lib/words.ts'
import { Progress } from './Rewards.tsx'
import { Failed, Loader } from './Status.tsx'

export function Home({ userId }: { userId: string }) {
  const profile = useProfile(userId)
  const summary = usePracticeSummary(userId)
  const groups = useGroups(userId)
  const { rewards, isPending, isError, refetch } = useRewards(userId)

  // One loader for the whole screen, instead of parts popping in one by one.
  if (profile.isPending || summary.isPending || groups.isPending || isPending) return <main><Loader /></main>
  const isTeacher = profile.data?.isTeacher ?? false
  // Someone who only teaches comes for their groups. They don't need practice or quests, unless they play too.
  const onlyTeaches = isTeacher && !!groups.data?.every((g) => g.teaching) && rewards?.xp === 0
  // Joining or creating the first group is what a new account needs most.
  const groupsFirst = onlyTeaches || groups.data?.length === 0
  return (
    <main className="home">
      <h1>{profile.data ? `Hello, ${profile.data.name}` : 'Hello'}</h1>
      {groupsFirst && <Groups userId={userId} isTeacher={isTeacher} />}
      {!onlyTeaches && <Today userId={userId} />}
      {rewards && !onlyTeaches && <Progress rewards={rewards} />}
      {isError && <Failed retry={refetch}>We couldn’t load your progress.</Failed>}
      <Games userId={userId} />
      {!groupsFirst && <Groups userId={userId} isTeacher={isTeacher} />}
    </main>
  )
}

function Today({ userId }: { userId: string }) {
  const summary = usePracticeSummary(userId)
  if (!summary.data) return <Failed retry={() => summary.refetch()}>We couldn’t load your practice.</Failed>

  const { due, fresh } = summary.data
  if (due + fresh === 0) {
    return (
      <section className="today done" aria-labelledby="today-title">
        <span className="badge"><Icon name="check" size={28} /></span>
        <div>
          <h2 id="today-title">Nothing to practise right now</h2>
          <p>New words from your teacher come up here, and words you’ve practised come back just before you’d forget them. Until then, play a game.</p>
        </div>
      </section>
    )
  }
  return (
    <section className="today" aria-labelledby="today-title">
      <div>
        <h2 id="today-title">{wordCount(due + fresh)} to practise</h2>
        <ul className="counts">
          {fresh > 0 && <li><Icon name="plus" />{fresh} new</li>}
          {due > 0 && <li><Icon name="repeat" />{due} to repeat</li>}
          <li><Icon name="clock" />3 minutes</li>
        </ul>
      </div>
      <Link to="/practice" className="button go"><Icon name="play" />Start practice</Link>
    </section>
  )
}

const GAMES = [
  { mode: 'sprint', to: '/games/sprint', icon: 'bolt', title: 'Synonym Sprint', about: 'As many synonyms as you can in 60 seconds' },
  { mode: 'match', to: '/games/match', icon: 'pairs', title: 'Match', about: 'Pair up words that mean the same' },
  { mode: 'spelling', to: '/games/spelling', icon: 'pencil', title: 'Spelling', about: 'Fill in the letters of the word' },
] as const

function Games({ userId }: { userId: string }) {
  const best = usePracticeSummary(userId).data?.best ?? {}
  return (
    <section className="section" aria-labelledby="games-title">
      <h2 id="games-title">Games</h2>
      <ul className="games">
        {GAMES.map((game) => (
          <li key={game.mode}>
            <Link to={game.to} className={game.mode}>
              <span className="badge"><Icon name={game.icon} size={28} /></span>
              <strong>{game.title}</strong>
              <span className="about">{game.about}</span>
              {best[game.mode] !== undefined && <span className="best">Best {best[game.mode]}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
