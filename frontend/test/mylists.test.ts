// A student's progress in each list, and practising one list.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { BadRequest, handle } from '../../supabase/functions/practice/practice.ts'
import type { Round } from '../../supabase/functions/practice/rules.ts'
import { currentList, readyCount, type GroupProgress } from '../src/lib/progress.ts'
import type { MyList } from '../src/lib/practice.ts'
import { startDatabase } from './fake-supabase.ts'

const { db, as, rpc } = await startDatabase()
const tina = '00000000-0000-0000-0000-000000000001' // teaches Sam and Sue
const sam = '00000000-0000-0000-0000-000000000002'
const sue = '00000000-0000-0000-0000-000000000003'
const eva = '00000000-0000-0000-0000-000000000004' // in no group
let group: string
const lists: Record<string, string> = {}

const see = async (who: string | null, zone: string | null = 'UTC') => (await as<{ l: MyList[] }>(who, 'select my_lists($1) as l', [zone]))[0]!.l
const counts = async (who: string) => Object.fromEntries((await see(who)).map((l) => [l.title, [l.started, l.ready, l.total]]))
const start = (who: string, list: string) => handle(rpc, who, { action: 'start', mode: 'practice', list }) as Promise<Round>
const asked = (round: Round) => [...new Set(round.questions.map((q) => q.reveal.lemma))].sort()

before(async () => {
  for (const [name, id] of [['Tina', tina], ['Sam', sam], ['Sue', sue], ['Eva', eva]]) await db.query('insert into auth.users values ($1, $2)', [id, { name, is_teacher: id === tina }])
  await db.exec(`
    insert into synsets (id, pos, gloss) select 's' || i, 'n', 'meaning ' || i from generate_series(0, 60) i;
    insert into words select 'w' || i, 'en', 'word' || chr(97 + i / 26) || chr(97 + i % 26), 'word' || chr(97 + i / 26) || chr(97 + i % 26), 'n', i, 2, true, 's' || i from generate_series(0, 60) i;`)
  const [made] = await as<{ id: string; join_code: string }>(tina, "select * from create_group('Tuesday')")
  group = made!.id
  for (const who of [sam, sue]) await as(who, 'select * from join_group($1)', [made!.join_code])
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
  // Words 0-2, 3-9 and 10-13. Word 0 is on two lists.
  for (const [title, due, words] of [['Past', day(-3), [0, 1, 2]], ['Later', null, [3, 4, 5, 6, 7, 8, 9]], ['Soon', day(5), [10, 11, 12, 13, 0]]] as const) {
    lists[title] = (await as<{ id: string }>(tina, 'insert into lists (group_id, title, due_on) values ($1, $2, $3) returning id', [group, title, due]))[0]!.id
    for (const n of words) await as(tina, 'insert into list_items (list_id, group_id, word_id, synset_id) values ($1, $2, $3, $4)', [lists[title], group, `w${n}`, `s${n}`])
  }
})

test('lists come in the order practice uses, and only to students', async () => {
  assert.deepEqual((await see(sam)).map((l) => l.title), ['Soon', 'Past', 'Later'])
  assert.deepEqual(await counts(sam), { Soon: [0, 0, 5], Past: [0, 0, 3], Later: [0, 0, 7] })
  assert.deepEqual([await see(tina), await see(eva)], [[], []])
  assert.equal((await see(sam, 'Nowhere/Land')).length, 3)
  await assert.rejects(see(null), /permission denied/)
  await assert.rejects(as(sam, 'select practice_list($1, $2)', [sam, lists.Soon]), /permission denied/)
})

test('practising one list asks nothing else, and starts only its words', async () => {
  const round = await start(sam, lists.Later!)
  assert.equal(round.intros.length, 5)
  assert.ok(round.intros.every((i) => ['w3', 'w4', 'w5', 'w6', 'w7'].includes(i.word.wordId!)))
  for (const [position, q] of round.questions.entries()) await handle(rpc, sam, { action: 'answer', round: round.id, position, attempt: 0, given: q.answer })
  assert.deepEqual(await counts(sam), { Soon: [0, 0, 5], Past: [0, 0, 3], Later: [5, 0, 7] })
  assert.deepEqual((await counts(sue)).Later, [0, 0, 7])
})

test('a list can be gone over before its words are due, without changing when they come back', async () => {
  const when = async () => (await db.query('select word_id, due_at, interval_days from cards where user_id = $1 order by word_id', [sam])).rows
  const rest = await start(sam, lists.Later!)
  assert.equal(rest.intros.length, 2)
  assert.equal(asked(rest).length, 7, 'the two new words, and the five that were started')
  for (const n of [8, 9]) await db.query("insert into cards (user_id, word_id, synset_id, status, interval_days, ease, lapses, due_at) values ($1, $2, $3, 'learning', 1, 2.3, 0, now() + interval '1 day') on conflict do nothing", [sam, `w${n}`, `s${n}`])
  await db.query("update cards set due_at = now() + interval '1 day', interval_days = 1 where user_id = $1", [sam])
  const again = await start(sam, lists.Later!)
  assert.deepEqual([again.intros.length, asked(again).length], [0, 7])
  const before = await when()
  for (const [position, q] of again.questions.entries()) await handle(rpc, sam, { action: 'answer', round: again.id, position, attempt: 0, given: q.answer })
  assert.deepEqual(await when(), before)
  // The usual practice still leaves them alone.
  const usual = (await handle(rpc, sam, { action: 'start', mode: 'practice', words: 'group' })) as Round
  assert.ok(usual.questions.every((q) => !['w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9'].includes(q.word.wordId!)))
})

test('someone else’s list gives nothing, and nonsense is refused', async () => {
  assert.deepEqual(await start(eva, lists.Later!), { id: '', mode: 'practice', intros: [], questions: [] })
  await assert.rejects(start(sam, 'nonsense'), BadRequest)
})

test('ready means the same to the student and the teacher', async () => {
  // Every kind of history: two ways on two days, one way, one day, a later mistake, known with and without proof, only in a game.
  await db.query('delete from answers where user_id = $1', [sam])
  await db.query('delete from cards where user_id = $1', [sam])
  const card = (n: number, status = 'learning') => db.query("insert into cards (user_id, word_id, synset_id, status, interval_days, ease, lapses, due_at) values ($1, $2, $3, $4, 1, 2, 0, now())", [sam, `w${n}`, `s${n}`, status])
  const answer = async (n: number, kind: string, correct: boolean, daysAgo: number) => {
    const { rows } = await db.query<{ id: string }>("insert into rounds (user_id, mode) values ($1, 'practice') returning id", [sam])
    await db.query("insert into answers (user_id, round_id, position, attempt, word_id, synset_id, kind, given, correct, created_at) values ($1, $2, 0, 0, $3, $4, $5, 'x', $6, now() - $7 * interval '1 day')", [sam, rows[0]!.id, `w${n}`, `s${n}`, kind, correct, daysAgo])
  }
  for (const n of [3, 4, 5, 6]) await card(n)
  for (const n of [7, 8]) await card(n, 'known')
  await answer(3, 'meaning', true, 2); await answer(3, 'word', true, 1)
  await answer(4, 'meaning', true, 2); await answer(4, 'meaning', true, 1)
  await answer(5, 'meaning', true, 0); await answer(5, 'word', true, 0)
  await answer(6, 'meaning', true, 3); await answer(6, 'word', true, 2); await answer(6, 'word', false, 1)
  await answer(7, 'word', true, 1)
  assert.deepEqual((await counts(sam)).Later, [6, 2, 7])
  const progress = (await as<{ p: GroupProgress }>(tina, "select group_progress($1, 'UTC') as p", [group]))[0]!.p
  const student = progress.students.find((s) => s.id === sam)!
  assert.equal(readyCount(student, progress.words.filter((w) => /^w[3-9]$/.test(w.wordId!))), 2)
})

test('the teacher’s card names the list the group is working on', () => {
  const learner = (...started: string[]) => ({ id: started.join(), days: [], lastDay: null, words: Object.fromEntries(started.map((key) => [key, { state: 'learning' as const, misses: 0, mistakes: [] }])) })
  const list = (title: string, dueOn: string | null, first: number, ...keys: string[]) => ({ title, dueOn, first, keys })
  const all = [list('newer', null, 9, 'e'), list('older', null, 1, 'a', 'b'), list('past', '2027-01-01', 4, 'c'), list('soon', '2027-01-20', 6, 'd', 'f', 'g')]
  const at = (...students: ReturnType<typeof learner>[]) => {
    const now = currentList(all, students, '2027-01-10')
    return now && [now.list.title, now.started]
  }
  assert.deepEqual(at(learner()), ['soon', 0])
  assert.deepEqual(at(learner('d', 'f', 'g'), learner('d', 'f')), ['soon', 2], 'rounded down, so it never looks finished too early')
  assert.deepEqual(at(learner('d', 'f', 'g')), ['older', 0])
  assert.deepEqual(at(learner('d', 'f', 'g', 'a', 'b')), ['past', 0])
  assert.equal(at(learner('a', 'b', 'c', 'd', 'e', 'f', 'g')), null)
  assert.equal(currentList([list('empty', null, 0)], [learner()], '2027-01-10'), null)
})
