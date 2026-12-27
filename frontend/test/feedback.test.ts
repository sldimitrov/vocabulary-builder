// What people think of the app: who can write and read it, and when we ask.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { before, test } from 'node:test'
import { isTimeToAsk, QUESTIONS, tidy } from '../src/lib/feedback.ts'
import { startDatabase } from './fake-supabase.ts'

const { db, as } = await startDatabase()
const query = readFileSync(new URL('../../supabase/queries/feedback.sql', import.meta.url), 'utf8')
const tina = '00000000-0000-0000-0000-000000000001' // teaches Sam
const sam = '00000000-0000-0000-0000-000000000002'
const give = (who: string | null, form: string, ease: number, answers: unknown = {}, owner = who) =>
  as(who, `insert into feedback (user_id, form, ease, answers, may_contact, sent_at) values ($1, $2, $3, $4, false, now())
    on conflict (user_id, form) do update set ease = excluded.ease, answers = excluded.answers, may_contact = excluded.may_contact, sent_at = excluded.sent_at`, [owner, form, ease, JSON.stringify(answers)])

before(async () => {
  await db.exec('alter table auth.users add column email text')
  for (const [name, id] of [['Tina', tina], ['Sam', sam]]) await db.query('insert into auth.users values ($1, $2, $3)', [id, { name, is_teacher: id === tina }, `${name}@example.com`])
  const [group] = await as<{ join_code: string }>(tina, "select * from create_group('Tuesday')")
  await as(sam, 'select * from join_group($1)', [group!.join_code])
})

test('people give their own feedback, change it, and see nobody else’s', async () => {
  await give(sam, 'student', 2, { confused: 'the start' })
  await give(sam, 'student', 4, { helps: ['match', 'own'], confused: 'the start' })
  assert.deepEqual(await as(sam, 'select ease, answers from feedback'), [{ ease: 4, answers: { helps: ['match', 'own'], confused: 'the start' } }])
  assert.deepEqual(await as(tina, 'select * from feedback'), [])
  await assert.rejects(give(null, 'student', 3), /permission denied/)
  await assert.rejects(as(null, 'select * from feedback'), /permission denied/)
})

test('nobody can write as someone else', async () => {
  await assert.rejects(give(tina, 'student', 1, {}, sam), /row-level security/)
  await assert.rejects(give(tina, 'teacher', 1, {}, sam), /row-level security/)
  await as(tina, 'update feedback set ease = 1')
  await assert.rejects(as(sam, 'update feedback set user_id = $1', [tina]), /row-level security/)
  await assert.rejects(as(sam, 'delete from feedback'), /permission denied/)
  assert.deepEqual((await db.query('select user_id, ease from feedback')).rows, [{ user_id: sam, ease: 4 }])
})

test('nonsense is refused', async () => {
  for (const ease of [0, 6]) await assert.rejects(give(sam, 'student', ease), /check constraint/)
  await assert.rejects(give(sam, 'visitor', 3), /check constraint/)
  await assert.rejects(give(sam, 'student', 3, ['a']), /check constraint/)
  await assert.rejects(give(sam, 'student', 3, { change: 'x'.repeat(20_000) }), /check constraint/)
  // As much as the form allows, in Bulgarian, still fits.
  const longest = Object.fromEntries(QUESTIONS.teacher.map((q) => [q.id, q.kind === 'text' ? 'щ'.repeat(1000) : q.options[0]!.id]))
  await give(tina, 'teacher', 5, longest)
})

test('the owner’s query shows every question, and an email only with permission', async () => {
  const row = async (form: string) => (await db.query<Record<string, unknown>>(query)).rows.find((r) => r.who === form)!
  assert.equal((await row('student'))['students: what helps'], 'match, own')
  assert.equal((await row('student'))['may write to'], null)
  await as(sam, 'update feedback set may_contact = true')
  assert.equal((await row('student'))['may write to'], 'Sam@example.com')
  for (const { id } of [...QUESTIONS.student, ...QUESTIONS.teacher]) assert.ok(query.includes(`'${id}'`), id)
})

test('deleting an account deletes its feedback', async () => {
  await db.query('delete from auth.users where id = $1', [sam])
  assert.deepEqual((await db.query('select form from feedback')).rows, [{ form: 'teacher' }])
})

test('we ask only people who have used the app for a while', () => {
  const now = Date.parse('2027-01-20T12:00:00Z')
  const ask = (form: 'student' | 'teacher', days: number, used = true) => isTimeToAsk(form, new Date(now - days * 864e5).toISOString(), used, now)
  assert.deepEqual([ask('student', 6), ask('student', 7), ask('student', 30, false)], [false, true, false])
  assert.deepEqual([ask('teacher', 13), ask('teacher', 14)], [false, true])
})

test('empty answers are left out', () => {
  assert.deepEqual(tidy({ a: '  ', b: [], c: ' yes ', d: ['x'] }), { c: 'yes', d: ['x'] })
})
