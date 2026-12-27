import { formatNumber, t, type Text } from './i18n.ts'

// The rules of XP, ranks, quests and stamps. Everything is worked out from what someone did each day, and nothing is
// stored. So changing a rule here changes everyone's past rewards too: never make one harder without a good reason.

/** One day of practice, as the my_rewards function in the database counts it. */
export type Day = {
  day: string
  answers: number
  correct: number
  spelling: number
  synonyms: number
  /** The longest run of right answers reached that day. It carries over from the day before. */
  combo: number
  night: boolean
  early: boolean
  /** Words that became known through practice. */
  mastered: number
  /** Words missed at least twice, then right again. */
  comeback: number
  /** Practice and spelling rounds of five questions or more without a miss. */
  perfect: number
  /** Best scores that day. */
  sprint: number
  match: number
  matches: number
  cleanMatches: number
}
export type Activity = { words: number; days: Day[] }

const XP = 10
const SPELLING_XP = 15
export const QUEST_XP = 30
export const ALL_QUESTS_XP = 60
export const DAILY_GOAL = 100

// Ranks -----------------------------------------------------------------------------------------

const RANKS: [xp: number, title: Text][] = [
  [0, 'Reader'], [150, 'Note-taker'], [400, 'Copyist'], [800, 'Scribe'], [1500, 'Proofreader'], [2500, 'Editor'],
  [4000, 'Translator'], [6500, 'Wordsmith'], [10_000, 'Linguist'], [15_000, 'Etymologist'], [25_000, 'Lexicographer'],
]
/** `to` is null for the highest rank. */
export type Rank = { number: number; title: string; from: number; to: number | null }

export function rankFor(xp: number): Rank {
  const i = RANKS.findLastIndex(([needed]) => xp >= needed)
  return { number: i + 1, title: t(RANKS[i][1]), from: RANKS[i][0], to: RANKS[i + 1]?.[0] ?? null }
}

// Quests ----------------------------------------------------------------------------------------

type QuestRule = { id: string; title: Text; target: number; game: 'round' | 'spelling' | 'sprint' | 'match'; count: (day: Day) => number }
/** Only things anyone can do on any day. That leaves out new words, which depend on the teacher. */
const QUESTS: QuestRule[] = [
  { id: 'perfect-1', title: 'Finish a practice or spelling round without a miss', target: 1, game: 'round', count: (d) => d.perfect },
  { id: 'spell-6', title: 'Spell 6 words right', target: 6, game: 'spelling', count: (d) => d.spelling },
  { id: 'spell-12', title: 'Spell 12 words right', target: 12, game: 'spelling', count: (d) => d.spelling },
  { id: 'synonyms-15', title: 'Find 15 synonyms', target: 15, game: 'sprint', count: (d) => d.synonyms },
  { id: 'sprint-120', title: 'Score 120 in one Synonym Sprint', target: 120, game: 'sprint', count: (d) => d.sprint },
  { id: 'combo-10', title: 'Get 10 right in a row', target: 10, game: 'sprint', count: (d) => d.combo },
  { id: 'match-2', title: 'Play Match twice', target: 2, game: 'match', count: (d) => d.matches },
  { id: 'match-clean', title: 'Clear a Match without a miss', target: 1, game: 'match', count: (d) => d.cleanMatches },
]
const QUESTS_PER_DAY = 3
export type Quest = { id: string; title: string; target: number; to: '/games/spelling' | '/games/sprint' | '/games/match'; value: number; done: boolean }

/** The same three all day for one person, each for a different part of the app. */
function questRules(person: string, day: string): QuestRule[] {
  const score = (quest: QuestRule) => {
    let hash = 2166136261 // FNV-1a, with a final mix so similar days give unrelated picks
    for (const char of `${person}|${day}|${quest.id}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507)
    return (hash ^ (hash >>> 13)) >>> 0
  }
  const picked: QuestRule[] = []
  for (const quest of [...QUESTS].sort((a, b) => score(a) - score(b))) {
    if (picked.length < QUESTS_PER_DAY && !picked.some((p) => p.game === quest.game)) picked.push(quest)
  }
  return picked
}

function questsOn(person: string, day: Day): Quest[] {
  return questRules(person, day.day).map(({ id, title, target, game, count }) => ({
    id, target,
    title: t(title),
    to: `/games/${game === 'round' ? 'spelling' : game}`,
    value: Math.min(target, count(day)),
    done: count(day) >= target,
  }))
}

// Stamps ----------------------------------------------------------------------------------------

/** Each stamp can be earned again in a better material. */
export const MATERIALS: Text[] = ['Pencil', 'Ink', 'Marker', 'Foil']

export type StampId =
  | 'words' | 'mastered' | 'streak' | 'correct' | 'combo' | 'sprint' | 'match' | 'spelling'
  | 'perfect' | 'comeback' | 'goal' | 'quests' | 'night' | 'early'
type StampRule = { id: StampId; title: Text; about: (n: string) => string; targets: number[]; /** A riddle, shown until it's earned. */ secret?: Text }
const STAMPS: StampRule[] = [
  { id: 'words', title: 'Collector', about: (n) => t('{n} words practised', { n }), targets: [10, 50, 250, 1000] },
  { id: 'mastered', title: 'By heart', about: (n) => t('{n} words known through practice', { n }), targets: [5, 25, 100, 500] },
  { id: 'streak', title: 'Slow burn', about: (n) => t('{n} days of practice in a row', { n }), targets: [3, 7, 30, 100] },
  { id: 'correct', title: 'Quite right', about: (n) => t('{n} right answers', { n }), targets: [50, 250, 1000, 5000] },
  { id: 'combo', title: 'Unbroken', about: (n) => t('{n} right answers in a row', { n }), targets: [10, 20, 40, 80] },
  { id: 'sprint', title: 'Quick thinker', about: (n) => t('{n} points in one Synonym Sprint', { n }), targets: [100, 300, 600, 900] },
  { id: 'match', title: 'Perfect pair', about: (n) => t('{n} points in one Match', { n }), targets: [150, 220, 250, 270] },
  { id: 'spelling', title: 'Letter by letter', about: (n) => t('{n} words spelled right', { n }), targets: [10, 50, 250, 1000] },
  { id: 'perfect', title: 'Clean copy', about: (n) => (n === '1' ? t('A round without a miss') : t('{n} rounds without a miss', { n })), targets: [1, 10, 50, 200] },
  { id: 'comeback', title: 'Second wind', about: (n) => t('{n} tricky words won back', { n }), targets: [3, 15, 60, 200] },
  { id: 'goal', title: 'On target', about: (n) => (n === '1' ? t('{xp} XP in one day', { xp: DAILY_GOAL }) : t('{xp} XP a day on {n} days', { xp: DAILY_GOAL, n })), targets: [1, 7, 30, 100] },
  { id: 'quests', title: 'Errand runner', about: (n) => t('{n} daily quests finished', { n }), targets: [3, 15, 60, 200] },
  { id: 'night', title: 'Night owl', about: () => t('Answered between midnight and 4 am'), targets: [1], secret: 'Some words only come out after dark.' },
  { id: 'early', title: 'Early bird', about: () => t('Answered between 5 and 7 am'), targets: [1], secret: 'It gets the worm.' },
]

export type Stamp = {
  id: StampId
  title: string
  /** The best material earned so far: 0 is pencil, -1 is none yet. */
  tier: number
  tiers: number
  value: number
  /** What the best one was for; for a secret stamp not earned yet, its riddle. */
  about: string
  hidden: boolean
  next: { target: number; about: string } | null
}

const about = (rule: StampRule, tier: number) => rule.about(formatNumber(rule.targets[tier]))

function stampFor(rule: StampRule, value: number): Stamp {
  const { id, title, targets, secret } = rule
  const tier = targets.findLastIndex((target) => value >= target)
  const hidden = secret !== undefined && tier < 0
  return {
    id, tier, value, hidden,
    title: t(hidden ? 'Secret' : title),
    tiers: targets.length,
    about: hidden ? t(secret) : tier < 0 ? '' : about(rule, tier),
    next: hidden || tier + 1 === targets.length ? null : { target: targets[tier + 1], about: about(rule, tier + 1) },
  }
}

// Everything together ---------------------------------------------------------------------------

const nextDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

const quietDay = (day: string): Day => ({
  day, answers: 0, correct: 0, spelling: 0, synonyms: 0, combo: 0, night: false, early: false,
  mastered: 0, comeback: 0, perfect: 0, sprint: 0, match: 0, matches: 0, cleanMatches: 0,
})

export type Rewards = {
  xp: number
  xpToday: number
  rank: Rank
  /** Days in a row up to today, or up to yesterday while today is still open. */
  streak: number
  practisedToday: boolean
  quests: Quest[]
  stamps: Stamp[]
}

export function rewardsFrom({ words, days }: Activity, person: string, today: string): Rewards {
  let [xp, xpToday, goals, questsDone, run, longest] = [0, 0, 0, 0, 0, 0]
  let last = ''
  for (const day of days) {
    const done = questsOn(person, day).filter((q) => q.done).length
    const earned = (day.correct - day.spelling) * XP + day.spelling * SPELLING_XP + done * QUEST_XP + (done === QUESTS_PER_DAY ? ALL_QUESTS_XP : 0)
    xp += earned
    questsDone += done
    if (earned >= DAILY_GOAL) goals++
    if (day.day === today) xpToday = earned
    if (day.answers === 0) continue // a round finished just after midnight
    run = last && nextDay(last) === day.day ? run + 1 : 1
    longest = Math.max(longest, run)
    last = day.day
  }
  const sum = (count: (day: Day) => number) => days.reduce((total, day) => total + count(day), 0)
  const most = (count: (day: Day) => number) => days.reduce((best, day) => Math.max(best, count(day)), 0)
  // Everything here only ever grows, so nobody loses a stamp.
  const values: Record<StampId, number> = {
    words, streak: longest, goal: goals, quests: questsDone,
    mastered: sum((d) => d.mastered), correct: sum((d) => d.correct), spelling: sum((d) => d.spelling),
    perfect: sum((d) => d.perfect), comeback: sum((d) => d.comeback),
    combo: most((d) => d.combo), sprint: most((d) => d.sprint), match: most((d) => d.match),
    night: most((d) => Number(d.night)), early: most((d) => Number(d.early)),
  }
  return {
    xp, xpToday,
    rank: rankFor(xp),
    streak: last !== '' && (last === today || nextDay(last) === today) ? run : 0,
    practisedToday: last === today,
    quests: questsOn(person, days.find((d) => d.day === today) ?? quietDay(today)),
    stamps: STAMPS.map((rule) => stampFor(rule, values[rule.id])),
  }
}

/** What a round was worth. */
export type Earned = { xp: number; quests: Quest[]; allQuests: boolean; rankUp: Rank | null; stamps: Stamp[] }

export function earnedBetween(before: Rewards, after: Rewards): Earned {
  const wasDone = (id: string) => before.quests.some((q) => q.id === id && q.done)
  const quests = after.quests.filter((q) => q.done && !wasDone(q.id))
  return {
    xp: after.xp - before.xp,
    quests,
    allQuests: quests.length > 0 && after.quests.every((q) => q.done),
    rankUp: after.rank.number > before.rank.number ? after.rank : null,
    stamps: after.stamps.filter((stamp, i) => stamp.tier > before.stamps[i].tier),
  }
}
