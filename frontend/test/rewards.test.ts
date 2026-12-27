// Rewards: how each day is counted from saved answers, and what the rules make of it.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { newSchedule, knownSchedule, review } from '../../supabase/functions/practice/schedule.ts'
import { setLanguage } from '../src/lib/i18n.ts'
import { earnedBetween, rankFor, rewardsFrom, type Activity, type Day } from '../src/lib/rewards.ts'
import { startDatabase } from './fake-supabase.ts'

setLanguage('en')
const { db, as } = await startDatabase()
const sam = '00000000-0000-0000-0000-000000000002'
const eva = '00000000-0000-0000-0000-000000000003'
const max = '00000000-0000-0000-0000-000000000004'
const rewards = async (who: string | null, zone: string | null = 'UTC') => (await as<{ r: Activity }>(who, 'select my_rewards($1) as r', [zone]))[0]!.r

/** Each answer is [right, kind, attempt]. */
type Given = [correct: boolean, kind?: string, attempt?: number]
async function play(who: string, mode: string, at: string, answers: Given[], score: number | null = null, finished: string | null = at) {
  const { rows } = await db.query<{ id: string }>(
    'insert into rounds (user_id, mode, score, created_at, finished_at) values ($1, $2, $3, $4, $5) returning id', [who, mode, score, at, finished])
  for (const [i, [correct, kind = 'meaning', attempt = 0]] of answers.entries()) {
    await db.query(
      "insert into answers (user_id, round_id, position, attempt, word_id, synset_id, kind, given, correct, created_at) values ($1, $2, $3, $4, 'w0', 's0', $5, '', $6, $7)",
      [who, rows[0]!.id, i, attempt, kind, correct, at])
  }
}
const right = (n: number, kind?: string): Given[] => Array.from({ length: n }, () => [true, kind])

before(async () => {
  for (const [name, id] of [['Sam', sam], ['Eva', eva], ['Max', max]]) await db.query('insert into auth.users values ($1, $2)', [id, { name }])
  await db.exec(`
    insert into synsets (id, pos, gloss) select 's' || i, 'n', 'meaning' from generate_series(0, 200) i;
    insert into words select 'w' || i, 'en', 'word' || i, 'word' || i, 'n', i, 2, true, 's' || i from generate_series(0, 200) i;`)
})

test('counts each day in the person’s own timezone, and only their own answers', async () => {
  await play(sam, 'spelling', '2027-03-01T23:30:00Z', right(5, 'spelling'), 50)
  await play(sam, 'sprint', '2027-03-02T12:00:00Z', [...right(3, 'synonym'), [false, 'synonym'], ...right(2, 'synonym')], 50)
  await play(sam, 'match', '2027-03-02T13:00:00Z', [[false, 'match'], [true, 'match', 1], ...right(4, 'match')], 200)

  const utc = await rewards(sam)
  assert.deepEqual(utc.days.map((d) => [d.day, d.answers, d.correct]), [['2027-03-01', 5, 5], ['2027-03-02', 11, 9]])
  const [first, second] = utc.days as [Day, Day]
  assert.deepEqual([first.spelling, first.perfect, first.combo, first.night], [5, 1, 5, false])
  // The run of five carries over. The second try in Match doesn't count.
  assert.deepEqual([second.combo, second.synonyms, second.sprint, second.match, second.matches, second.cleanMatches], [8, 9, 50, 200, 1, 0])

  const sofia = await rewards(sam, 'Europe/Sofia')
  assert.deepEqual(sofia.days.map((d) => [d.day, d.answers, d.night]), [['2027-03-02', 16, true]])
  for (const odd of ['Etc/Unknown', '', null]) assert.deepEqual(await rewards(sam, odd), utc, String(odd))

  assert.deepEqual(await rewards(eva), { words: 0, days: [] })
  await assert.rejects(rewards(null), /permission denied/)
})

test('rounds count when they’re finished; answers count either way', async () => {
  await play(eva, 'practice', '2027-03-01T23:59:00Z', right(6), null, '2027-03-02T00:01:00Z')
  await play(eva, 'practice', '2027-03-01T10:00:00Z', right(6), null, null)
  await play(eva, 'practice', '2027-03-01T10:00:00Z', right(4))
  await play(eva, 'practice', '2027-03-01T10:00:00Z', [...right(5), [false]])
  await play(eva, 'match', '2027-03-01T10:00:00Z', right(6, 'match'), 250)
  const { days } = await rewards(eva)
  assert.deepEqual(days.map((d) => [d.day, d.answers, d.perfect, d.cleanMatches]), [['2027-03-01', 28, 0, 1], ['2027-03-02', 0, 1, 0]])
  assert.equal(rewardsFrom({ words: 0, days }, eva, '2027-03-02').streak, 1)
})

test('finds known and won-back words by the same rules as practice', async () => {
  let seed = 7
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const expected = { mastered: 0, comeback: 0 }
  const saved: { word: number; at: number; correct: boolean }[] = []
  for (let word = 1; word <= 200; word++) {
    let now = Date.UTC(2027, 0, 1) + word * 1000
    const isKnown = random() < 0.2
    let card = isKnown ? knownSchedule(now) : newSchedule(now)
    await db.query('insert into cards (user_id, word_id, synset_id, status, interval_days, ease, lapses, due_at, created_at) values ($1, $2, $3, $4, 0, 1, 0, now(), $5)',
      [max, `w${word}`, `s${word}`, card.status, new Date(now)])
    if (isKnown) now += 1 + random() * 80 * 864e5
    for (let i = 0; i < 12; i++) {
      const correct = random() < 0.8
      const next = review(card, correct, Math.round(now))
      if (next !== card && correct) {
        if (card.interval_days < 21 && next.status === 'known') expected.mastered++
        if (card.interval_days < 1 && card.lapses >= 2) expected.comeback++
      }
      saved.push({ word, at: Math.round(now), correct })
      card = next
      // Mostly just after it's due, sometimes too early.
      now = random() < 0.8 ? Math.max(now, Date.parse(card.due_at)) + 1000 + random() * 864e5 : now + 1000 + random() * 864e5
    }
  }
  // One round, saved in the order of time as in real life.
  const { rows } = await db.query<{ id: string }>("insert into rounds (user_id, mode) values ($1, 'practice') returning id", [max])
  saved.sort((a, b) => a.at - b.at)
  await db.query(`
    insert into answers (user_id, round_id, position, attempt, word_id, synset_id, kind, given, correct, created_at)
    select $1, $2, nr, 0, 'w' || (a ->> 'word'), 's' || (a ->> 'word'), 'meaning', '', (a ->> 'correct')::boolean, to_timestamp((a ->> 'at')::float8 / 1000)
    from jsonb_array_elements($3::jsonb) with ordinality x (a, nr) order by nr`, [max, rows[0]!.id, JSON.stringify(saved)])

  const { words, days } = await rewards(max)
  assert.equal(words, 200)
  assert.ok(expected.mastered > 20 && expected.comeback > 20, JSON.stringify(expected))
  assert.deepEqual({ mastered: days.reduce((n, d) => n + d.mastered, 0), comeback: days.reduce((n, d) => n + d.comeback, 0) }, expected)
})

// The rules, without a database -------------------------------------------------------------------

const day = (day: string, more: Partial<Day> = {}): Day => ({
  day, answers: 1, correct: 0, spelling: 0, synonyms: 0, combo: 0, night: false, early: false,
  mastered: 0, comeback: 0, perfect: 0, sprint: 0, match: 0, matches: 0, cleanMatches: 0, ...more,
})
/** A day on which every quest is finished, whichever three they are. */
const busy = { perfect: 1, spelling: 12, correct: 27, synonyms: 15, sprint: 120, combo: 10, matches: 2, cleanMatches: 1 }

test('XP: 10 per right answer, 15 for spelling, 30 per quest and 60 for all three', () => {
  assert.equal(rewardsFrom({ words: 0, days: [day('2027-01-01', { correct: 3, spelling: 2 })] }, sam, '2027-01-01').xp, 40)
  const { xp, xpToday, quests } = rewardsFrom({ words: 0, days: [day('2027-01-01', busy)] }, sam, '2027-01-01')
  assert.deepEqual([xp, xpToday, quests.filter((q) => q.done).length], [150 + 180 + 90 + 60, 480, 3])
})

test('ranks', () => {
  assert.deepEqual(rankFor(0), { number: 1, title: 'Reader', from: 0, to: 150 })
  assert.deepEqual([rankFor(149).number, rankFor(150).number, rankFor(99_999).to], [1, 2, null])
})

test('a streak survives until the end of the next day, and its stamp stays', () => {
  const days = ['2027-02-27', '2027-02-28', '2027-03-01'].map((d) => day(d))
  const on = (today: string) => rewardsFrom({ words: 0, days }, sam, today)
  assert.deepEqual([on('2027-03-01').streak, on('2027-03-02').streak, on('2027-03-03').streak], [3, 3, 0])
  assert.deepEqual([on('2027-03-01').practisedToday, on('2027-03-02').practisedToday], [true, false])
  assert.equal(on('2027-05-01').stamps.find((s) => s.id === 'streak')!.tier, 0)
  assert.equal(rewardsFrom({ words: 0, days: [...days, day('2027-03-03')] }, sam, '2027-03-03').streak, 1)
})

test('three quests a day, for different games, that stay the same all day', () => {
  const seen = new Set<string>()
  for (let i = 1; i <= 28; i++) {
    const today = `2027-02-${String(i).padStart(2, '0')}`
    const { quests } = rewardsFrom({ words: 0, days: [] }, sam, today)
    assert.equal(quests.length, 3)
    assert.deepEqual(rewardsFrom({ words: 9, days: [day(today)] }, sam, today).quests.map((q) => q.id), quests.map((q) => q.id))
    for (const { id } of quests) seen.add(id)
  }
  assert.equal(seen.size, 8, 'every quest comes up within a month')
})

test('secret stamps are riddles until earned', () => {
  const night = (more: Partial<Day>) => rewardsFrom({ words: 0, days: [day('2027-01-01', more)] }, sam, '2027-01-01').stamps.find((s) => s.id === 'night')!
  assert.deepEqual([night({}).title, night({}).next], ['Secret', null])
  assert.deepEqual([night({ night: true }).title, night({ night: true }).tier], ['Night owl', 0])
})

test('what a round earned: XP, new quests, stamps and a new rank', () => {
  const at = (more: Partial<Day>) => rewardsFrom({ words: 0, days: [day('2027-01-01', more)] }, sam, '2027-01-01')
  const earned = earnedBetween(at({ correct: 2 }), at(busy))
  assert.deepEqual([earned.xp, earned.quests.length, earned.allQuests, earned.rankUp?.number], [460, 3, true, 3])
  assert.ok(earned.stamps.some((s) => s.id === 'combo' && s.tier === 0))
  const nothing = earnedBetween(at(busy), at(busy))
  assert.deepEqual(nothing, { xp: 0, quests: [], allQuests: false, rankUp: null, stamps: [] })
})
