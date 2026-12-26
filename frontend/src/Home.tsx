import { Link } from '@tanstack/react-router'
import { Groups } from './Groups.tsx'
import { usePracticeSummary } from './lib/practice.ts'
import { useProfile } from './lib/queries.ts'
import { wordCount } from './lib/words.ts'

export function Home({ userId }: { userId: string }) {
  const profile = useProfile(userId)

  return (
    <main className="home">
      <h1>{profile.data ? `Hello, ${profile.data.name}` : 'Hello'}</h1>
      <Practise userId={userId} />
      <Groups userId={userId} />
    </main>
  )
}

const GAMES = [
  { mode: 'sprint', to: '/games/sprint', title: 'Synonym Sprint', about: 'As many synonyms as you can in 60 seconds' },
  { mode: 'match', to: '/games/match', title: 'Match', about: 'Pair up words that mean the same' },
  { mode: 'spelling', to: '/games/spelling', title: 'Spelling', about: 'Type the word from its meaning' },
] as const

function Practise({ userId }: { userId: string }) {
  const summary = usePracticeSummary(userId)
  const { due = 0, fresh = 0, best = {} } = summary.data ?? {}

  return (
    <section className="practise" aria-labelledby="practise-title">
      <h2 id="practise-title">Practise</h2>
      {summary.isPending && <p role="status">Looking for words to practise…</p>}
      {summary.isError && (
        <p className="error" role="alert">
          We couldn’t load your practice. <button type="button" className="link" onClick={() => summary.refetch()}>Try again</button>
        </p>
      )}
      {summary.data && (due + fresh > 0 ? (
        <>
          <p>{[due > 0 && `${wordCount(due)} due again`, fresh > 0 && `${wordCount(fresh)} new to you`].filter(Boolean).join(', ')}.</p>
          <div className="buttons"><Link to="/practice" className="button primary">Practise for 3 minutes</Link></div>
        </>
      ) : (
        <p>Nothing is due. New words from your teacher come up here, and words you’ve practised come back just before you’d forget them.</p>
      ))}
      <ul className="games">
        {GAMES.map((game) => (
          <li key={game.mode}>
            <Link to={game.to}>
              <strong>{game.title}</strong>
              <span>{game.about}</span>
              {best[game.mode] !== undefined && <span className="best">Best {best[game.mode]}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
