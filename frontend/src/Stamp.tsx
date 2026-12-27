import { useId } from 'react'
import { t } from './lib/i18n.ts'
import { MATERIALS, type StampId } from './lib/rewards.ts'

/** Line drawings on a 24 by 24 grid. */
const DRAWINGS: Record<StampId, string> = {
  words: 'M12 6.5C10 5 7 4.5 3 4.5v13c4 0 7 .5 9 2 2-1.5 5-2 9-2v-13c-4 0-7 .5-9 2zM12 6.5v13',
  mastered: 'M12 20S4 15 4 9a4 4 0 0 1 8-1.5A4 4 0 0 1 20 9c0 6-8 11-8 11z',
  streak: 'M12 3c1 4 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.5 1 2 1.6 2.2C10.5 8.5 10.5 5.5 12 3z',
  correct: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.5l2.7 2.7L16 9.5',
  sprint: 'M13 3L5 14h6l-1 7 8-11h-6z',
  combo: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7L12 17',
  match: 'M4 4h10v10H4zM10 10h10v10H10z',
  spelling: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  perfect: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z',
  comeback: 'M4 9h10a5.5 5.5 0 0 1 0 11H8M4 9l4.5-4.5M4 9l4.5 4.5',
  goal: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 11.9v.2',
  quests: 'M5 4h14v16H5zM8 9l1 1 2-2M8 15l1 1 2-2M14 9.5h2.5M14 15.5h2.5',
  night: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
  early: 'M3 19h18M6.5 15.5a5.5 5.5 0 0 1 11 0M12 4v3M4.5 8.5l2 2M19.5 8.5l-2 2',
}
const SECRET = 'M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3M12 18v.2'

/** The outline of a postage stamp, 80 by 96, with a perforation every 8 units. */
const PERFORATED = (() => {
  const side = (count: number, dx: number, dy: number) =>
    `l${dx * 1.5} ${dy * 1.5}a2.5 2.5 0 0 0 ${dx * 5} ${dy * 5}l${dx * 1.5} ${dy * 1.5}`.repeat(count)
  return `M0 0${side(10, 1, 0)}${side(12, 0, 1)}${side(10, -1, 0)}${side(12, 0, -1)}z`
})()

/** Decoration only: the words next to it say what it is. */
export function StampArt({ id, tier, hidden = false, className = '' }: { id: StampId; tier: number; hidden?: boolean; className?: string }) {
  const uid = useId()
  const locked = tier < 0
  const foil = tier === 3
  return (
    <svg className={`stamp ${locked ? 'locked' : `m${tier}`} ${className}`} viewBox="-1 -1 82 98" aria-hidden="true">
      {foil && (
        <defs>
          <linearGradient id={`${uid}f`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffd1e8" /><stop offset="0.3" stopColor="#c9d6ff" /><stop offset="0.55" stopColor="#c2f5e4" />
            <stop offset="0.8" stopColor="#fff3b0" /><stop offset="1" stopColor="#ffc9d9" />
          </linearGradient>
          <clipPath id={`${uid}c`}><path d={PERFORATED} /></clipPath>
        </defs>
      )}
      <path className="stamp-paper" d={PERFORATED} style={foil ? { fill: `url(#${uid}f)` } : undefined} />
      <rect className="stamp-frame" x="8" y="8" width="64" height="80" />
      <path className="stamp-icon" pathLength={1} transform="translate(16 20) scale(2)" d={hidden ? SECRET : DRAWINGS[id]} />
      {!locked && <text className="stamp-value" x="40" y="82" textAnchor="middle">{t(MATERIALS[tier])}</text>}
      {foil && <g clipPath={`url(#${uid}c)`}><rect className="stamp-shine" x="-40" y="-10" width="22" height="120" /></g>}
    </svg>
  )
}

export function Flame({ lit }: { lit: boolean }) {
  return <svg viewBox="0 0 24 24" className={lit ? 'flame lit' : 'flame'} aria-hidden="true"><path d={DRAWINGS.streak} /></svg>
}
