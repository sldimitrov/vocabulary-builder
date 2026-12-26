// The teacher's view: who can see it, what it shows, and what it keeps private.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { byPractice, daysThisWeek, lastWeek, regularMistakes, stateOf, wordKey, type Cell, type GroupProgress, type StudentProgress } from '../src/lib/progress.ts'
import { startDatabase } from './fake-supabase.ts'

const { db, as } = await startDatabase()
const tina = '00000000-0000-0000-0000-000000000001' // teaches Sam and Sue
const sam = '00000000-0000-0000-0000-000000000002'
const sue = '00000000-0000-0000-0000-000000000003'
const olga = '00000000-0000-0000-0000-000000000004' // teaches another group, where Sam learns too
let group: string
let other: string
let own: string // the group's own word

const see = async (who: string | null, id = group, zone: string | null = 'UTC') =>
  (await as<{ p: GroupProgress | null }>(who, 'select group_progress($1, $2) as p', [id, zone]))[0]!.p
const word = (n: number) => `w${n} s${n}`
const state = async (n: number | string, who = sam) => stateOf((await see(tina))!.students.find((s) => s.id === who)!, typeof n === 'string' ? n : word(n))

type Given = { word: number | string; right: boolean; kind?: string; given?: string; daysAgo?: number; attempt?: number; mode?: string }
async function answer(who: string, ...answers: Given[]) {
  for (const { word, right, kind = 'meaning', given = 'x', daysAgo = 0, attempt = 0, mode = 'practice' } of answers) {
    const { rows } = await db.query<{ id: string }>('insert into rounds (user_id, mode) values ($1, $2) returning id', [who, mode])
    const ref = typeof word === 'string' ? [null, null, word] : [`w${word}`, `s${word}`, null]
    await db.query(`insert into answers (user_id, round_id, position, attempt, word_id, synset_id, custom_word_id, kind, given, correct, created_at)
      values ($1, $2, 0, $3, $4, $5, $6, $7, $8, $9, now() - $10 * interval '1 day')`, [who, rows[0]!.id, attempt, ...ref, kind, given, right, daysAgo])
  }
}
const card = (who: string, n: number, status: string) =>
  db.query("insert into cards (user_id, word_id, synset_id, status, interval_days, ease, lapses, due_at) values ($1, $2, $3, $4, 1, 2, 0, now())", [who, `w${n}`, `s${n}`, status])

before(async () => {
  for (const [name, id] of [['Tina', tina], ['Sam', sam], ['Sue', sue], ['Olga', olga]]) {
    await db.query('insert into auth.users values ($1, $2)', [id, { name, is_teacher: id === tina || id === olga }])
  }
  await db.exec(`
    insert into synsets (id, pos, gloss) select 's' || i, 'n', 'meaning ' || i from generate_series(0, 20) i;
    insert into words select 'w' || i, 'en', 'word' || i, 'word' || i, 'n', i, 2, true, 's' || i from generate_series(0, 20) i;`)
  type Group = { id: string; join_code: string }
  const [a] = await as<Group>(tina, "select * from create_group('Tuesday')")
  const [b] = await as<Group>(olga, "select * from create_group('Other')")
  group = a!.id
  other = b!.id
  for (const who of [sam, sue]) await as(who, 'select * from join_group($1)', [a!.join_code])
  await as(sam, 'select * from join_group($1)', [b!.join_code])

  const list = async (who: string, id: string) => (await as<{ id: string }>(who, "insert into lists (group_id, title) values ($1, 'Words') returning id", [id]))[0]!.id
  const [mine, second, theirs] = [await list(tina, group), await list(tina, group), await list(olga, other)]
  const add = 'insert into list_items (list_id, group_id, word_id, synset_id) values ($1, $2, $3, $4)'
  for (let n = 0; n < 10; n++) await as(tina, add, [mine, group, `w${n}`, `s${n}`])
  await as(tina, add, [second, group, 'w0', 's0']) // on two lists
  await as(olga, add, [theirs, other, 'w15', 's15'])
  own = (await as<{ id: string }>(tina, "insert into custom_words (group_id, term, explanation) values ($1, 'piece of cake', 'very easy') returning id", [group]))[0]!.id
  await as(tina, 'insert into list_items (list_id, group_id, custom_word_id) values ($1, $2, $3)', [mine, group, own])
})

test('only the group’s teacher sees anything', async () => {
  assert.deepEqual((await see(tina))!.students.map((s) => s.id), [sam, sue])
  for (const who of [sam, sue, olga]) assert.equal(await see(who), null)
  await assert.rejects(see(null), /permission denied/)
  // Saying "I'm a teacher" in the profile opens nothing.
  await as(sam, 'update profiles set is_teacher = true where id = auth.uid()')
  assert.equal(await see(sam), null)
})

test('each word once, in the order it was added, under the key the app uses', async () => {
  const { words } = (await see(tina))!
  assert.equal(words.length, 11)
  assert.deepEqual(words[0], { key: word(0), wordId: 'w0', term: 'word0', meaning: 'meaning 0' })
  assert.deepEqual(words[10], { key: own, wordId: null, term: 'piece of cake', meaning: 'very easy' })
  assert.equal(wordKey({ wordId: 'w0', synsetId: 's0', customWordId: null }), word(0))
  assert.equal(wordKey({ wordId: null, synsetId: null, customWordId: own }), own)
})

test('ready: right in two kinds of question on two different days, with no mistake since', async () => {
  assert.equal(await state(1), 'new')
  await answer(sam, { word: 1, right: true, kind: 'meaning', daysAgo: 3 }, { word: 1, right: true, kind: 'word', daysAgo: 3 })
  assert.equal(await state(1), 'learning', 'two kinds on one day')
  await answer(sam, { word: 2, right: true, daysAgo: 3 }, { word: 2, right: true, daysAgo: 1 })
  assert.equal(await state(2), 'learning', 'one kind on two days')
  await answer(sam, { word: 1, right: true, kind: 'meaning', daysAgo: 1 })
  assert.equal(await state(1), 'ready')
  assert.equal(await state(1, sue), 'new')
  await answer(sam, { word: 1, right: false })
  assert.equal(await state(1), 'learning', 'a mistake starts it over')
})

test('the group’s own words are always typed, so two days are enough', async () => {
  await answer(sam, { word: own, right: true, kind: 'spelling', daysAgo: 2 })
  assert.equal(await state(own), 'learning')
  await answer(sam, { word: own, right: true, kind: 'spelling' })
  assert.equal(await state(own), 'ready')
})

test('known has to be shown; "I know it already" is kept apart', async () => {
  await card(sam, 3, 'known')
  assert.equal(await state(3), 'claimed')
  await answer(sam, { word: 3, right: true })
  assert.equal(await state(3), 'known')
  await card(sam, 4, 'learning')
  assert.equal(await state(4), 'learning')
})

test('three mistakes in 30 days means it keeps going wrong, with the latest wrong words', async () => {
  await answer(sam,
    { word: 5, right: false, given: 'old one', kind: 'word', daysAgo: 40 },
    { word: 5, right: false, given: 'wrod5', kind: 'spelling', daysAgo: 2 },
    { word: 5, right: false, given: 'a long definition', kind: 'meaning', daysAgo: 1 })
  assert.equal(await state(5), 'learning')
  await answer(sam, { word: 5, right: false, given: 'journey', kind: 'synonym' }, { word: 5, right: false, given: ' ', kind: 'spelling' })
  const cell = (await see(tina))!.students[0]!.words[word(5)]
  assert.deepEqual(cell, { state: 'missing', misses: 4, mistakes: [{ given: 'journey', typed: false }, { given: 'wrod5', typed: true }] })
})

test('in Match only the first try counts', async () => {
  await answer(sam, ...[1, 2, 3].map((attempt) => ({ word: 6, right: false, mode: 'match', kind: 'match', attempt })))
  assert.equal(await state(6), 'new')
  await answer(sam, { word: 6, right: false, mode: 'match', kind: 'match' })
  assert.equal(await state(6), 'learning')
})

test('words that aren’t on this group’s lists stay private; practising them only counts as a day', async () => {
  await answer(sue, { word: 15, right: false, given: 'secret', kind: 'word', daysAgo: 1 }, { word: 16, right: true, daysAgo: 40 })
  const seen = await see(tina)
  assert.deepEqual(seen!.students[1]!.words, {})
  assert.equal(seen!.students[1]!.days.length, 1)
  assert.equal(seen!.students[1]!.lastDay, seen!.students[1]!.days[0])
  assert.ok(!/secret|w15|w16/.test(JSON.stringify(seen)))
  assert.ok(!/word5|w5/.test(JSON.stringify(await see(olga, other))))
})

test('a day starts at midnight where the teacher is; unknown places count as UTC', async () => {
  const at = async (zone: string | null) => (await see(tina, group, zone))!.students[1]!.days
  await db.query("update answers set created_at = date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' - interval '1 hour' where user_id = $1 and word_id = 'w15'", [sue])
  const [utc] = await at('UTC')
  assert.deepEqual(await at('Asia/Tokyo'), [lastWeek(utc!).at(-1)].map((d) => new Date(Date.parse(d!) + 864e5).toISOString().slice(0, 10)))
  for (const odd of ['Etc/Unknown', '', null]) assert.deepEqual(await at(odd), [utc])
})

test('someone who leaves disappears from it', async () => {
  await as(sue, 'delete from memberships')
  assert.deepEqual((await see(tina))!.students.map((s) => s.id), [sam])
})

// Without a database -----------------------------------------------------------------------------

const cell = (state: Cell['state'], misses = 0, mistakes: Cell['mistakes'] = []): Cell => ({ state, misses, mistakes })
const student = (id: string, words: Record<string, Cell>, days: string[] = []): StudentProgress => ({ id, words, days, lastDay: days.at(-1) ?? null })

test('regular mistakes: shared ones first, and nothing they have since got right', () => {
  const words = ['a', 'b', 'c', 'd'].map((key) => ({ key, wordId: key, term: key, meaning: '' }))
  const typo = { given: 'Aa', typed: true }
  const found = regularMistakes({ words, students: [
    student('1', { a: cell('learning', 1, [typo]), b: cell('missing', 6), c: cell('ready', 5), d: cell('learning', 2) }),
    student('2', { a: cell('learning', 1, [{ given: 'aa', typed: true }]), c: cell('known', 5) }),
  ] })
  assert.deepEqual(found.map((t) => [t.word.key, t.students, t.misses]), [['a', ['1', '2'], 2], ['b', ['1'], 6]])
  assert.equal(found[0]!.mistakes.length, 1)
})

test('the week ends today, and whoever practised least comes first', () => {
  assert.deepEqual(lastWeek('2027-03-02'), ['2027-02-24', '2027-02-25', '2027-02-26', '2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02'])
  const [busy, quiet, never] = [student('busy', {}, ['2027-03-01', '2027-03-02']), student('quiet', {}, ['2027-02-10']), student('never', {})]
  assert.equal(daysThisWeek(busy, '2027-03-02'), 2)
  assert.deepEqual([busy, quiet, never].sort(byPractice('2027-03-02')).map((s) => s.id), ['never', 'quiet', 'busy'])
})
