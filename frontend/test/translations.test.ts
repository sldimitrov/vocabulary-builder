// A pasted word table: from lists, through practice, to what the teacher sees.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { handle } from '../../supabase/functions/practice/practice.ts'
import { alternatives, buildCustomQuestion, isTranslated, type CustomFacts, type Supplies } from '../../supabase/functions/practice/questions.ts'
import type { Round } from '../../supabase/functions/practice/rules.ts'
import { stateOf, type GroupProgress } from '../src/lib/progress.ts'
import { startDatabase } from './fake-supabase.ts'

const { db, as, rpc } = await startDatabase()
const tina = '00000000-0000-0000-0000-000000000001' // teaches
const sam = '00000000-0000-0000-0000-000000000002' // student of Tina
const olga = '00000000-0000-0000-0000-000000000004' // teaches someone else
let group: string

const table = (pairs: Record<string, string>) => Object.entries(pairs).map(([term, explanation]) => ({ term, explanation }))
const home = { title: 'Home', words: table({ glass: 'чаша', cup: 'чаша', 'flat / apartment': 'апартамент', table: 'маса', door: 'врата', window: 'прозорец', doctor: 'лекар' }) }
const people = { title: 'People', words: table({ nurse: 'медицинска сестра', doctor: 'лекар', boy: 'момче' }) }
const paste = async (who: string | null, topics: unknown, id = group) =>
  (await as<{ n: number }>(who, 'select import_lists($1, $2) as n', [id, JSON.stringify(topics)]))[0]!.n
const count = async (what: string) => Number((await db.query<{ n: number }>(`select count(*) as n from ${what}`)).rows[0]!.n)

before(async () => {
  for (const [name, id] of [['Tina', tina], ['Sam', sam], ['Olga', olga]]) await db.query('insert into auth.users values ($1, $2)', [id, { name, is_teacher: id !== sam }])
  const [made] = await as<{ id: string; join_code: string }>(tina, "select * from create_group('Tuesday')")
  group = made!.id
  await as(sam, 'select * from join_group($1)', [made!.join_code])
})

test('one list per topic, in order; a word in two topics is one word', async () => {
  assert.equal(await paste(tina, [home, people]), 2)
  const lists = await as(sam, `select l.title, array_agg(c.term order by i.id) as terms from lists l
    join list_items i on i.list_id = l.id join custom_words c on c.id = i.custom_word_id group by l.id, l.title order by min(i.id)`)
  assert.deepEqual(lists, [
    { title: 'Home', terms: ['glass', 'cup', 'flat / apartment', 'table', 'door', 'window', 'doctor'] },
    { title: 'People', terms: ['nurse', 'doctor', 'boy'] },
  ])
  assert.equal(await count('custom_words'), 9)
  // Pasting again uses the words that are there. Another translation is another word.
  await paste(tina, [{ title: 'Again', words: table({ ' Table ': 'маса', table: 'таблица' }) }])
  assert.equal(await count('custom_words'), 10)
  await as(tina, "delete from lists where title = 'Again'")
})

test('only the group’s teacher can, and a failed import leaves nothing behind', async () => {
  const before = [await count('lists'), await count('custom_words')]
  for (const who of [sam, olga]) await assert.rejects(paste(who, [{ title: 'Mine', words: table({ sky: 'небе' }) }]), /row-level security/)
  await assert.rejects(paste(sam, [people]), /row-level security/) // even with words that exist already
  await assert.rejects(paste(null, [people]), /permission denied/)
  await assert.rejects(paste(tina, [{ title: 'Fine', words: table({ sky: 'небе' }) }, { title: ' ', words: table({ sea: 'море' }) }]), /check constraint/)
  await assert.rejects(paste(tina, Array(61).fill(people)), /Too many/)
  assert.deepEqual([await count('lists'), await count('custom_words')], before)
})

test('translations are chosen or typed, and no other option is right as well', async () => {
  const kinds = new Set<string>()
  for (let i = 0; i < 25; i++) {
    const round = (await handle(rpc, sam, { action: 'start', mode: 'practice' })) as Round
    assert.equal(round.intros.length, 5)
    assert.equal(round.questions.length, 10)
    for (const q of round.questions) {
      kinds.add(q.kind)
      if (q.kind === 'spelling') { assert.ok(!q.answer.includes('/')); continue }
      assert.equal(new Set(q.options).size, 4)
      assert.ok(q.options.includes(q.answer))
      if (/^(glass|cup)$/.test(q.reveal.lemma)) assert.equal(q.options.filter((o) => /^(glass|cup|чаша)$/.test(o)).length, 1)
    }
  }
  assert.deepEqual([...kinds].sort(), ['meaning', 'spelling', 'word'])
})

test('words too close in meaning, or the same word translated differently, are not options', () => {
  const word = (term: string, explanation: string): CustomFacts => ({ customWordId: term + explanation, term, explanation, example: null })
  const own = [['orange', 'оранжев'], ['sofa', 'диван'], ['couch', 'кушетка'], ['pear', 'круша'], ['plum', 'слива'], ['go', 'to move']].map(([t, e]) => word(t!, e!))
  const supplies: Supplies = { pools: new Map(), related: new Map([['orange', new Set(['orange', 'sofa'])]]), own }
  const question = buildCustomQuestion(word('orange', 'портокал'), 'meaning', supplies)!
  assert.deepEqual([...question.options].sort(), ['круша', 'кушетка', 'портокал', 'слива'])
  assert.equal(buildCustomQuestion(word('orange', 'портокал'), 'meaning', { ...supplies, own: own.slice(0, 4) }), null, 'too few left')
  assert.equal(buildCustomQuestion(word('go', 'to move'), 'word', supplies), null, 'an English explanation is only typed')
  assert.deepEqual(['маса', '(разг.) маса', 'to move', "to say 'да'"].map((e) => isTranslated(word('x', e))), [true, true, false, false])
  assert.deepEqual(alternatives('нося (дрехи) / Обличам се.'), ['нося', 'обличам се'])
})

test('ready: two kinds of question on two days, or typed on two days; choosing alone is not enough', async () => {
  const answer = async (term: string, kind: string, right: boolean, daysAgo: number, given = 'x') => {
    const { rows } = await db.query<{ id: string }>("insert into rounds (user_id, mode) values ($1, 'practice') returning id", [sam])
    await db.query(`insert into answers (user_id, round_id, position, attempt, custom_word_id, kind, given, correct, created_at)
      select $1, $2, 0, 0, id, $4, $6, $5, now() - $7 * interval '1 day' from custom_words where term = $3 and explanation <> 'таблица'`, [sam, rows[0]!.id, term, kind, right, given, daysAgo])
  }
  const see = async () => (await as<{ p: GroupProgress }>(tina, "select group_progress($1, 'UTC') as p", [group]))[0]!.p
  const state = async (term: string) => { const seen = await see(); return stateOf(seen.students[0]!, seen.words.find((w) => w.term === term)!.key) }

  await answer('door', 'meaning', true, 2)
  await answer('door', 'meaning', true, 1)
  assert.equal(await state('door'), 'learning')
  await answer('door', 'word', true, 0)
  assert.equal(await state('door'), 'ready')
  await answer('window', 'spelling', true, 2)
  await answer('window', 'spelling', true, 1)
  assert.equal(await state('window'), 'ready')

  await answer('boy', 'meaning', false, 1, 'лекар')
  await answer('boy', 'word', false, 1, 'nurse')
  await answer('boy', 'spelling', false, 0, 'boi')
  const seen = await see()
  assert.deepEqual(seen.students[0]!.words[seen.words.find((w) => w.term === 'boy')!.key],
    { state: 'missing', misses: 3, mistakes: [{ given: 'boi', typed: true }, { given: 'nurse', typed: false }] })
})

test('a student who is removed and joins again gets their progress back', async () => {
  const see = async () => (await as<{ p: GroupProgress }>(tina, "select group_progress($1, 'UTC') as p", [group]))[0]!.p.students
  const queue = async () => ((await rpc('practice_queue', { person: sam })) as unknown[]).length
  const [before, words] = [await see(), await queue()]
  assert.ok(Object.keys(before[0]!.words).length > 0 && words > 0)
  await as(tina, 'delete from memberships where group_id = $1 and user_id = $2', [group, sam])
  assert.deepEqual([await see(), await queue()], [[], 0])
  const [{ join_code }] = (await as<{ join_code: string }>(tina, 'select join_code from groups where id = $1', [group])) as [{ join_code: string }]
  await as(sam, 'select * from join_group($1)', [join_code])
  assert.deepEqual([await see(), await queue()], [before, words])
})
