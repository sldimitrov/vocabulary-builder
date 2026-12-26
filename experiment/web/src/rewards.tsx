import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { BadgeId, BadgeView, Rank, Rewards } from './api.ts';
import { Loading, Marked, settled, tally, useApp, useLoad } from './shared.tsx';

const MATERIALS = ['Pencil', 'Ink', 'Marker', 'Foil'];

/** Line drawings on a 24 by 24 grid. */
const ICONS: Record<BadgeId, string> = {
  words: 'M12 6.5C10 5 7 4.500 3 4.500v13c4 0 7 .5 9 2 2-1.500 5-2 9-2v-13c-4 0-7 .5-9 2zM12 6.500v13',
  mastered: 'M12 20S4 15 4 9a4 4 0 0 1 8-1.500A4 4 0 0 1 20 9c0 6-8 11-8 11z',
  streak: 'M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 1.600 2.200C10.500 8.500 10.500 5.500 12 3z',
  correct: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.500l2.700 2.700L16 9.500',
  sprint: 'M13 3L5 14h6l-1 7 8-11h-6z',
  combo: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700L12 17',
  match: 'M4 4h10v10H4zM10 10h10v10H10z',
  spelling: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  perfect: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z',
  comeback: 'M4 9h10a5.500 5.500 0 0 1 0 11H8M4 9l4.500-4.500M4 9l4.500 4.500',
  goal: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 11.900v.2',
  quests: 'M5 4h14v16H5zM8 9l1 1 2-2M8 15l1 1 2-2M14 9.500h2.500M14 15.500h2.500',
  night: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z',
  early: 'M3 19h18M6.500 15.500a5.500 5.500 0 0 1 11 0M12 4v3M4.500 8.500l2 2M19.500 8.500l-2 2',
};
const SECRET = 'M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .5-1.500 1.200-1.500 2.300M12 18v.2';

/** The outline of a postage stamp, 80 by 96, with a perforation every 8 units. */
const PERFORATED = (() => {
  const side = (count: number, dx: number, dy: number) =>
    `l${dx * 1.5} ${dy * 1.5}a2.5 2.5 0 0 0 ${dx * 5} ${dy * 5}l${dx * 1.5} ${dy * 1.5}`.repeat(count);
  return `M0 0${side(10, 1, 0)}${side(12, 0, 1)}${side(10, -1, 0)}${side(12, 0, -1)}z`;
})();

/** `tier` -1 means not earned yet. */
export function Stamp({ id, tier, hidden = false, className = '' }: { id: BadgeId; tier: number; hidden?: boolean; className?: string }) {
  const uid = useId();
  const locked = tier < 0;
  return (
    <svg className={`stamp ${locked ? 'locked' : `m${tier}`} ${className}`} viewBox="-1 -1 82 98" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}f`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd1e8" /><stop offset="0.3" stopColor="#c9d6ff" /><stop offset="0.55" stopColor="#c2f5e4" />
          <stop offset="0.8" stopColor="#fff3b0" /><stop offset="1" stopColor="#ffc9d9" />
        </linearGradient>
        <clipPath id={`${uid}c`}><path d={PERFORATED} /></clipPath>
      </defs>
      <path className="stamp-paper" d={PERFORATED} style={tier === 3 ? { fill: `url(#${uid}f)` } : undefined} />
      <rect className="stamp-frame" x="8" y="8" width="64" height="80" />
      <path className="stamp-icon" pathLength={1} transform="translate(16 20) scale(2)" d={hidden ? SECRET : ICONS[id]} />
      {!locked && <text className="stamp-value" x="40" y="82" textAnchor="middle">{MATERIALS[tier]}</text>}
      {tier === 3 && <g clipPath={`url(#${uid}c)`}><rect className="stamp-shine" x="-40" y="-10" width="22" height="120" /></g>}
    </svg>
  );
}

/** Counts up to a number. The final value is always reached, even in a background tab. */
export function CountUp({ to }: { to: number }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [value, setValue] = useState(still ? to : 0);
  useEffect(() => {
    if (still) return setValue(to);
    const start = performance.now(); // unlike Date, never jumps when the clock is changed
    const timer = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / 700);
      setValue(Math.round(to * (1 - (1 - t) ** 3)));
      if (t === 1) clearInterval(timer);
    }, 30);
    return () => clearInterval(timer);
  }, [to, still]);
  return <><span aria-hidden="true">{value.toLocaleString()}</span><span className="sr">{to.toLocaleString()}</span></>;
}

export function RankBar() {
  const { rank, xpTotal } = useApp().me.stats;
  const share = rank.to === null ? 1 : (xpTotal - rank.from) / (rank.to - rank.from);
  return (
    <div className="rank">
      <span className="rank-number" aria-hidden="true">{rank.number}</span>
      <p><strong>{rank.title}</strong> <span className="note">rank {rank.number}</span></p>
      <div className="meter fill" role="progressbar" aria-label="Progress to next rank" aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${share * 100}%` }} />
      </div>
      <p className="note">{rank.to === null ? `${xpTotal.toLocaleString()} XP, the highest rank there is` : `${(rank.to - xpTotal).toLocaleString()} XP to the next rank`}</p>
    </div>
  );
}

export function Quests() {
  const { quests } = useApp().me.stats;
  const done = quests.filter((q) => q.done).length;
  return (
    <section className="quests">
      <h2>Today’s quests</h2>
      <ul>
        {quests.map((q) => (
          <li key={q.id} className={q.done ? 'done' : ''}>
            <svg viewBox="0 0 24 24" className="tick" aria-hidden="true"><circle cx="12" cy="12" r="10" />{q.done && <path pathLength={1} d="M7 12.500l3.500 3.500L17 9" />}</svg>
            {q.done ? <Marked draw>{q.title}</Marked> : <a href={`#/${q.path}`}>{q.title}</a>}
            <span className="note">{q.done ? 'Done' : `+${q.xp} XP`}</span>
            {!q.done && q.target > 1 && (
              <div className="quest-progress">
                <div className="meter thin fill"><span style={{ width: `${(q.value / q.target) * 100}%` }} /></div>
                <span className="note">{q.value} of {q.target}</span>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="note">{done === quests.length ? 'All done, with a 60 XP bonus. New ones tomorrow.' : 'Finish all three for 60 XP extra.'}</p>
    </section>
  );
}

/** Shown when a round ends: what it was worth, and how far it moved you. */
export function Earned({ save }: { save: () => void }) {
  const { refresh } = useApp();
  const [xp, setXp] = useState<number | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    save();
    void settled().then(async () => {
      const earned = tally.xp;
      tally.xp = 0;
      await refresh();
      setXp(earned);
    });
  });
  if (xp === null) return null;
  return (
    <div className="earned">
      <p className="earned-xp">+<CountUp to={xp} /> XP</p>
      <RankBar />
      <Quests />
    </div>
  );
}

const nextTier = (b: BadgeView) => b.tiers[b.tier + 1];

function Pips({ badge }: { badge: BadgeView }) {
  return (
    <span className="pips" role="img" aria-label={`${badge.tier + 1} of ${badge.tiers.length} earned`}>
      {badge.tiers.map((t, i) => <i key={t.target} className={i <= badge.tier ? `m${i}` : ''} title={badge.hidden ? undefined : `${MATERIALS[i]}: ${t.about}`} />)}
    </span>
  );
}

function BadgeProgress({ badge }: { badge: BadgeView }) {
  const next = nextTier(badge);
  if (badge.hidden) return <span className="note">{badge.tiers[0]!.about}</span>;
  if (!next) return <span className="note">{badge.tiers.at(-1)!.about}. Complete.</span>;
  return (
    <>
      <span className="note">{next.about}</span>
      <span className="quest-progress">
        <span className="meter thin fill"><span style={{ width: `${Math.min(1, badge.value / next.target) * 100}%` }} /></span>
        <span className="note">{Math.min(badge.value, next.target).toLocaleString()} of {next.target.toLocaleString()}</span>
      </span>
    </>
  );
}

/** The three badges you're nearest to, for the home screen. */
export function NextBadges() {
  const { data } = useLoad<BadgeView[]>('badges');
  if (!data) return null;
  const close = data
    .filter((b) => !b.hidden && nextTier(b))
    .sort((a, b) => b.value / nextTier(b)!.target - a.value / nextTier(a)!.target)
    .slice(0, 3);
  const earned = data.reduce((sum, b) => sum + b.tier + 1, 0);
  const all = data.reduce((sum, b) => sum + b.tiers.length, 0);
  return (
    <section className="next-badges">
      <h2>Within reach</h2>
      <ul>
        {close.map((b) => (
          <li key={b.id}>
            <Stamp id={b.id} tier={b.tier} />
            <div><strong>{b.title}</strong><BadgeProgress badge={b} /></div>
          </li>
        ))}
      </ul>
      <a href="#/badges">See your collection, {earned} of {all}</a>
    </section>
  );
}

export function Badges() {
  const { data, error, reload } = useLoad<BadgeView[]>('badges');
  if (!data) return <main><Loading error={error} retry={reload} /></main>;
  const earned = data.reduce((sum, b) => sum + b.tier + 1, 0);
  const all = data.reduce((sum, b) => sum + b.tiers.length, 0);
  return (
    <main className="badges">
      <header>
        <h1>Stamp collection</h1>
        <p className="lede"><strong>{earned}</strong> of {all} collected. Each stamp is reissued in better materials as you go: pencil, ink, marker, then foil.</p>
      </header>
      <RankBar />
      <ul className="album">
        {data.map((b, i) => (
          <li key={b.id} style={{ '--i': i } as CSSProperties}>
            <Stamp id={b.id} tier={b.tier} hidden={b.hidden} />
            <div><strong>{b.title}</strong><BadgeProgress badge={b} />{b.tiers.length > 1 && <Pips badge={b} />}</div>
          </li>
        ))}
      </ul>
    </main>
  );
}

const STROKES = 26;
const COLOURS = ['var(--marker)', 'var(--pen)', 'var(--right)', 'var(--wrong)'];
function Burst() {
  const [strokes] = useState(() =>
    Array.from({ length: STROKES }, (_, i) => {
      const angle = (i / STROKES) * Math.PI * 2 + Math.random() * 0.3;
      const reach = 130 + Math.random() * 150;
      return {
        '--x': `${Math.cos(angle) * reach}px`, '--y': `${Math.sin(angle) * reach}px`,
        '--turn': `${Math.random() * 540 - 270}deg`, '--late': `${Math.random() * 0.12}s`,
        width: `${14 + Math.random() * 22}px`, background: COLOURS[i % COLOURS.length],
      } as CSSProperties;
    }),
  );
  return <div className="burst" aria-hidden="true">{strokes.map((style, i) => <i key={i} style={style} />)}</div>;
}

/** The big moment: new stamps thump onto the page, and a new rank is announced. */
export function Ceremony({ unlocked, rankUp, onClose }: { unlocked: Rewards['unlocked']; rankUp: Rank | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const single = unlocked.length === 1 ? unlocked[0]! : null;
  return (
    <dialog ref={dialog} className="ceremony" onClose={onClose} aria-labelledby="ceremony-title">
      <Burst />
      <div className="ceremony-body">
        {rankUp && <p className="new-rank"><span className="rank-number">{rankUp.number}</span> You’re now a <strong><Marked draw>{rankUp.title}</Marked></strong></p>}
        {unlocked.length > 0 && (
          <ul className={single ? 'struck single' : 'struck'}>
            {unlocked.map((b, i) => (
              <li key={`${b.id}${b.tier}`} style={{ '--i': i } as CSSProperties}>
                <Stamp id={b.id} tier={b.tier} className="strike" />
                {!single && <><strong>{b.title}</strong><span className="note">{b.about}</span></>}
              </li>
            ))}
          </ul>
        )}
        <h2 id="ceremony-title">
          {single ? single.title : unlocked.length ? `${unlocked.length} new stamps` : 'You’ve gone up a rank'}
        </h2>
        {single && <p className="lede">{single.about}</p>}
        <div className="actions">
          <button type="button" className="primary" autoFocus onClick={() => dialog.current?.close()}>Continue</button>
          {unlocked.length > 0 && <a className="button" href="#/badges" onClick={() => dialog.current?.close()}>See collection</a>}
        </div>
      </div>
    </dialog>
  );
}

export function Flame({ lit }: { lit: boolean }) {
  return <svg viewBox="0 0 24 24" className={lit ? 'flame lit' : 'flame'} aria-hidden="true"><path d={ICONS.streak} /></svg>;
}
