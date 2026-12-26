/** Spaced repetition: decides when a word should come back. Same rules as experiment/server/srs.ts. */
export type Schedule = {
  status: 'learning' | 'known'
  interval_days: number
  ease: number
  lapses: number
  /** ISO time. */
  due_at: string
}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const RETRY = 10 * MINUTE
const MIN_EASE = 1.3
const MAX_INTERVAL = 365
/** A word that survives a gap this long counts as known. */
export const KNOWN_AFTER_DAYS = 21
const CHECK_KNOWN_AFTER_DAYS = 60

const iso = (time: number) => new Date(time).toISOString()

export const newSchedule = (now: number): Schedule => ({ status: 'learning', interval_days: 0, ease: 2.3, lapses: 0, due_at: iso(now) })

/** For words the person says they already know: one check much later, no drilling. */
export const knownSchedule = (now: number): Schedule => ({
  status: 'known', interval_days: CHECK_KNOWN_AFTER_DAYS, ease: 2.5, lapses: 0, due_at: iso(now + CHECK_KNOWN_AFTER_DAYS * DAY),
})

export function review(card: Schedule, correct: boolean, now: number): Schedule {
  if (!correct) {
    return { status: 'learning', interval_days: 0, ease: Math.max(MIN_EASE, card.ease - 0.2), lapses: card.lapses + 1, due_at: iso(now + RETRY) }
  }
  // Extra practice before a word is due is welcome, but doesn't prove long-term memory.
  if (now < Date.parse(card.due_at)) return card
  const interval =
    card.interval_days < 1 ? 1 : card.interval_days < 3 ? 3 : Math.min(MAX_INTERVAL, Math.round(card.interval_days * card.ease))
  return {
    status: interval >= KNOWN_AFTER_DAYS ? 'known' : 'learning',
    interval_days: interval,
    ease: Math.min(2.8, card.ease + 0.03),
    lapses: card.lapses,
    due_at: iso(now + interval * DAY),
  }
}
