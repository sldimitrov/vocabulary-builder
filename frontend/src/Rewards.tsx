// XP, rank, streak, quests and stamps, as they show up on Home, on their own page and after a round.
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Icon } from './Icon.tsx'
import { useRewards } from './lib/queries.ts'
import { ALL_QUESTS_XP, DAILY_GOAL, MATERIALS, QUEST_XP, type Earned, type Rewards, type Stamp } from './lib/rewards.ts'
import { Marked, Meter } from './Play.tsx'
import { Flame, StampArt } from './Stamp.tsx'
import { Failed, Loader } from './Status.tsx'

const number = (n: number) => n.toLocaleString('en')

export function RankBar({ rewards: { rank, xp } }: { rewards: Rewards }) {
  return (
    <div className="rank">
      <span className="rank-number" aria-hidden="true">{rank.number}</span>
      <p><strong>{rank.title}</strong> <small>rank {rank.number}</small></p>
      <Meter part={rank.to === null ? 1 : (xp - rank.from) / (rank.to - rank.from)} />
      <small>{rank.to === null ? `${number(xp)} XP, the highest rank there is` : `${number(rank.to - xp)} XP to the next rank`}</small>
    </div>
  )
}

/** On Home: rank, streak and today's quests. */
export function Progress({ rewards }: { rewards: Rewards }) {
  const { streak, practisedToday, xpToday, stamps } = rewards
  const earned = stamps.reduce((sum, stamp) => sum + stamp.tier + 1, 0)
  return (
    <section className="section" aria-labelledby="progress-title">
      <h2 id="progress-title">Your progress</h2>
      <div className="progress">
        <div className="panel">
          <RankBar rewards={rewards} />
          <ul className="facts">
            <li>
              <Flame lit={practisedToday} />
              <span>
                <strong>{streak} {streak === 1 ? 'day' : 'days'} in a row</strong>
                <small>{practisedToday ? 'Come back tomorrow to keep it going' : streak ? 'Practise today to keep it' : 'Practise today to start'}</small>
              </span>
            </li>
            <li>
              <Icon name="target" size={28} />
              <span>
                <strong>{number(xpToday)} XP today</strong>
                <small>{xpToday >= DAILY_GOAL ? 'Daily goal reached' : `The daily goal is ${DAILY_GOAL}`}</small>
              </span>
            </li>
            <li>
              <Icon name="stamp" size={28} />
              <span>
                <Link to="/stamps">{earned} {earned === 1 ? 'stamp' : 'stamps'}</Link>
                <small>See your collection</small>
              </span>
            </li>
          </ul>
        </div>
        <Quests rewards={rewards} />
      </div>
    </section>
  )
}

function Quests({ rewards: { quests } }: { rewards: Rewards }) {
  return (
    <div className="panel quests">
      <h3><Icon name="list" />Today’s quests</h3>
      <ul>
        {quests.map((quest) => (
          <li key={quest.id} className={quest.done ? 'done' : ''}>
            <span className="tick">{quest.done && <Icon name="check" />}</span>
            {quest.done ? <span><Marked>{quest.title}</Marked></span> : <Link to={quest.to}>{quest.title}</Link>}
            <small>{quest.done ? 'Done' : `+${QUEST_XP} XP`}</small>
            {!quest.done && quest.target > 1 && <Towards value={quest.value} target={quest.target} />}
          </li>
        ))}
      </ul>
      <small>{quests.every((q) => q.done) ? `All done, with ${ALL_QUESTS_XP} XP extra. New ones tomorrow.` : `Finish all three for ${ALL_QUESTS_XP} XP extra.`}</small>
    </div>
  )
}

function Towards({ value, target }: { value: number; target: number }) {
  const reached = Math.min(value, target)
  return <div className="towards"><Meter part={reached / target} /><small>{number(reached)} of {number(target)}</small></div>
}

// The collection --------------------------------------------------------------------------------

export function Stamps({ userId }: { userId: string }) {
  const { rewards, isError, refetch } = useRewards(userId)
  if (isError) return <main><Failed retry={refetch}>We couldn’t load your stamps.</Failed></main>
  if (!rewards) return <main><Loader /></main>

  const { stamps } = rewards
  const earned = stamps.reduce((sum, stamp) => sum + stamp.tier + 1, 0)
  const all = stamps.reduce((sum, stamp) => sum + stamp.tiers, 0)
  return (
    <main className="stack">
      <div>
        <h1>Stamps</h1>
        <p>{earned} of {all} collected. Most come in four materials: pencil, ink, marker, then foil.</p>
      </div>
      <RankBar rewards={rewards} />
      <ul className="album">
        {stamps.map((stamp, i) => (
          <li key={stamp.id} style={{ '--i': i } as CSSProperties}>
            <StampArt id={stamp.id} tier={stamp.tier} hidden={stamp.hidden} />
            <div>
              <h2>{stamp.title}</h2>
              <StampProgress stamp={stamp} />
              {stamp.tiers > 1 && (
                <span className="pips" role="img" aria-label={`${stamp.tier + 1} of ${stamp.tiers} earned`}>
                  {Array.from({ length: stamp.tiers }, (_, tier) => <i key={tier} className={tier <= stamp.tier ? `m${tier}` : ''} title={MATERIALS[tier]} />)}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </main>
  )
}

function StampProgress({ stamp: { next, about, value, hidden } }: { stamp: Stamp }) {
  if (!next) return <small>{about}{!hidden && '. Complete.'}</small>
  return (
    <>
      <small>{next.about}</small>
      <Towards value={value} target={next.target} />
    </>
  )
}

// After a round ---------------------------------------------------------------------------------

/** Counts up to a number. The final value is always reached, even in a background tab. */
function CountUp({ to }: { to: number }) {
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [value, setValue] = useState(still ? to : 0)
  useEffect(() => {
    if (still) return
    const start = performance.now()
    const timer = setInterval(() => {
      const part = Math.min(1, (performance.now() - start) / 700)
      setValue(Math.round(to * (1 - (1 - part) ** 3)))
      if (part === 1) clearInterval(timer)
    }, 30)
    return () => clearInterval(timer)
  }, [to, still])
  return <><span aria-hidden="true">{number(value)}</span><span className="sr">{number(to)}</span></>
}

export function EarnedPanel({ earned, rewards }: { earned: Earned; rewards: Rewards }) {
  return (
    <>
      <section className="panel earned" aria-label="What you earned">
        <p className="earned-xp">+<CountUp to={earned.xp} /> XP</p>
        {earned.quests.length > 0 && (
          <ul>
            {earned.quests.map((quest) => <li key={quest.id}><Icon name="check" /><span>{quest.title}</span><small>+{QUEST_XP} XP</small></li>)}
            {earned.allQuests && <li><Icon name="check" /><span>All of today’s quests</span><small>+{ALL_QUESTS_XP} XP</small></li>}
          </ul>
        )}
        <RankBar rewards={rewards} />
      </section>
      {(earned.stamps.length > 0 || earned.rankUp) && <Ceremony earned={earned} />}
    </>
  )
}

const COLOURS = ['var(--marker)', 'var(--pen)', 'var(--right)', 'var(--wrong)']
function Burst() {
  const [strokes] = useState(() =>
    Array.from({ length: 26 }, (_, i) => {
      const angle = (i / 26) * Math.PI * 2 + Math.random() * 0.3
      const reach = 130 + Math.random() * 150
      return {
        '--x': `${Math.cos(angle) * reach}px`, '--y': `${Math.sin(angle) * reach}px`,
        '--turn': `${Math.random() * 540 - 270}deg`, '--late': `${Math.random() * 0.12}s`,
        width: `${14 + Math.random() * 22}px`, background: COLOURS[i % COLOURS.length],
      } as CSSProperties
    }))
  return <div className="burst" aria-hidden="true">{strokes.map((style, i) => <i key={i} style={style} />)}</div>
}

/** The big moment: new stamps thump onto the page, and a new rank is announced. */
function Ceremony({ earned: { stamps, rankUp } }: { earned: Earned }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const single = stamps.length === 1 ? stamps[0] : null
  return (
    <dialog ref={dialog} className="ceremony" aria-labelledby="ceremony-title">
      <Burst />
      <div className="ceremony-body">
        <h2 id="ceremony-title">{single ? 'A new stamp' : stamps.length ? `${stamps.length} new stamps` : 'A new rank'}</h2>
        {stamps.length > 0 && (
          <ul className={single ? 'struck single' : 'struck'}>
            {stamps.map((stamp, i) => (
              <li key={stamp.id} style={{ '--i': i } as CSSProperties}>
                <StampArt id={stamp.id} tier={stamp.tier} className="strike" />
                <strong>{stamp.title}</strong>
                <small>{stamp.about}</small>
              </li>
            ))}
          </ul>
        )}
        {rankUp && <p className="new-rank"><span className="rank-number" aria-hidden="true">{rankUp.number}</span><span>You’re now a <strong><Marked>{rankUp.title}</Marked></strong></span></p>}
        <div className="buttons">
          <button type="button" className="primary" autoFocus onClick={() => dialog.current?.close()}><Icon name="check" />Continue</button>
          {stamps.length > 0 && <Link to="/stamps" className="button"><Icon name="stamp" />See collection</Link>}
        </div>
      </div>
    </dialog>
  )
}
