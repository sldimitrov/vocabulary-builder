import { Link } from '@tanstack/react-router'
import { FeedbackInvite } from './Feedback.tsx'
import { Groups } from './Groups.tsx'
import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'
import { useMyLists, usePracticeSummary, type MyList } from './lib/practice.ts'
import { useGroups, useProfile, useRewards } from './lib/queries.ts'
import { levelName, wordCount } from './lib/words.ts'
import { ListBar } from './ListBar.tsx'
import { OwnPractice } from './OwnWords.tsx'
import { Progress } from './Rewards.tsx'
import { Failed, Loader } from './Status.tsx'

export function Home({ userId }: { userId: string }) {
  const profile = useProfile(userId)
  const summary = usePracticeSummary(userId)
  const groups = useGroups(userId)
  const lists = useMyLists()
  const { rewards, isPending, isError, refetch } = useRewards(userId)

  // One loader for the whole screen, instead of parts popping in one by one.
  if (profile.isPending || summary.isPending || groups.isPending || lists.isPending || isPending) return <main><Loader /></main>
  const isTeacher = profile.data?.isTeacher ?? false
  // Practice and quests are left out for someone who only teaches, unless they play too.
  const onlyTeaches = isTeacher && !!groups.data?.every((g) => g.teaching) && rewards?.xp === 0
  const hasTeacher = !!groups.data?.some((g) => !g.teaching)
  // Teachers come for their groups. Joining the first one is also what a new account needs most, until they start learning alone.
  const alone = !!summary.data && (summary.data.level !== null || summary.data.due + summary.data.fresh > 0)
  const groupsFirst = isTeacher || (groups.data?.length === 0 && !alone)
  return (
    <main className="home">
      <h1>{profile.data ? t('Hello, {name}', { name: profile.data.name }) : t('Hello')}</h1>
      {groupsFirst && <Groups userId={userId} isTeacher={isTeacher} />}
      {!onlyTeaches && <Today userId={userId} hasTeacher={hasTeacher} />}
      {rewards && !onlyTeaches && <Progress rewards={rewards} />}
      {isError && <Failed retry={refetch}>{t('We couldn’t load your progress.')}</Failed>}
      <FeedbackInvite userId={userId} used={isTeacher ? !!groups.data?.some((g) => g.teaching) : !!rewards?.xp} />
      <Games userId={userId} />
      {!groupsFirst && <Groups userId={userId} isTeacher={isTeacher} />}
    </main>
  )
}

function Today({ userId, hasTeacher }: { userId: string; hasTeacher: boolean }) {
  const summary = usePracticeSummary(userId)
  if (!summary.data) return <Failed retry={() => summary.refetch()}>{t('We couldn’t load your practice.')}</Failed>

  const { own, level } = summary.data
  if (!hasTeacher) return <Alone own={own} level={level} />
  return (
    <>
      <FromTeacher due={summary.data.due - own.due} fresh={summary.data.fresh - own.fresh} />
      <OwnPractice summary={summary.data} />
    </>
  )
}

/** Without a teacher, their own words are the main thing. */
function Alone({ own, level }: { own: { due: number; fresh: number }; level: number | null }) {
  if (own.due + own.fresh > 0) return <ToPractise {...own} words="own" />
  return (
    <section className="today" aria-labelledby="today-title">
      <div>
        <h2 id="today-title">{level ? t('Learn 5 new words') : t('Learn on your own')}</h2>
        <p>{level ? t('They’re at about {level}. You can also add words you like from the dictionary.', { level: levelName(level) }) : t('Tap the words you know, and we’ll pick new ones at your level. It takes a minute.')}</p>
      </div>
      {level
        ? <Link to="/practice" search={{ words: 'own' }} className="button go"><Icon name="play" />{t('Start practice')}</Link>
        : <Link to="/placement" className="button go"><Icon name="target" />{t('Find my level')}</Link>}
    </section>
  )
}

function FromTeacher({ due, fresh }: { due: number; fresh: number }) {
  const list = useMyLists().data?.find((l) => l.started < l.total)
  if (due + fresh === 0) {
    return (
      <section className="today done" aria-labelledby="today-title">
        <span className="badge"><Icon name="check" size={28} /></span>
        <div>
          <h2 id="today-title">{t('Nothing to practise right now')}</h2>
          <p>{t('New words from your teacher come up here, and words you’ve practised come back just before you’d forget them. Until then, play a game.')}</p>
        </div>
      </section>
    )
  }
  return <ToPractise due={due} fresh={fresh} list={list} />
}

/** `list` is where the new words come from. */
function ToPractise({ due, fresh, words, list }: { due: number; fresh: number; words?: 'own'; list?: MyList }) {
  return (
    <section className="today" aria-labelledby="today-title">
      <div>
        <h2 id="today-title">{t('{words} to practise', { words: wordCount(due + fresh) })}</h2>
        <ul className="counts">
          {fresh > 0 && <li><Icon name="plus" />{t('{n} new', { n: fresh })}</li>}
          {due > 0 && <li><Icon name="repeat" />{t('{n} to repeat', { n: due })}</li>}
          <li><Icon name="clock" />{t('3 minutes')}</li>
        </ul>
        {list && <div className="now"><strong>{list.title}</strong><ListBar list={list} /></div>}
      </div>
      <Link to="/practice" search={{ words }} className="button go"><Icon name="play" />{t('Start practice')}</Link>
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
      <h2 id="games-title">{t('Games')}</h2>
      <ul className="games">
        {GAMES.map((game) => (
          <li key={game.mode}>
            <Link to={game.to} className={game.mode}>
              <span className="badge"><Icon name={game.icon} size={28} /></span>
              <strong>{t(game.title)}</strong>
              <span className="about">{t(game.about)}</span>
              {best[game.mode] !== undefined && <span className="best">{t('Best {score}', { score: best[game.mode]! })}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
