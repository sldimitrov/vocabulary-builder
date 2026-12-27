// Checks who can see and do what with people and groups.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { before, test } from 'node:test'
import { startDatabase, supabaseFolder } from './fake-supabase.ts'

const { db, as: run } = await startDatabase()

const people = {
  tina: '00000000-0000-0000-0000-000000000001', // teaches
  sam: '00000000-0000-0000-0000-000000000002', // student of Tina
  sue: '00000000-0000-0000-0000-000000000003', // student of Tina
  olga: '00000000-0000-0000-0000-000000000004', // teaches someone else
}
type Person = keyof typeof people
type Group = { id: string; name: string; join_code: string }
let group: Group

const as = <T>(who: Person | null, sql: string, params?: unknown[]) => run<T>(who && people[who], sql, params)
const names = async (who: Person) => (await as<{ name: string }>(who, 'select name from profiles order by name')).map((p) => p.name)

before(async () => {
  for (const [name, id] of Object.entries(people)) {
    await db.query('insert into auth.users values ($1, $2)', [id, { name, is_teacher: name === 'tina' || name === 'olga' }])
  }
  group = (await as<Group>('tina', "select * from create_group('  Tuesday group ')"))[0]!
  await as('olga', "select * from create_group('Other group')")
  for (const student of ['sam', 'sue'] as const) await as(student, 'select * from join_group($1)', [group.join_code])
})

test('signing up creates a profile, even without a usable name', async () => {
  const id = '00000000-0000-0000-0000-000000000009'
  await db.query('insert into auth.users values ($1, $2)', [id, { name: '   ' }])
  assert.deepEqual((await db.query('select name from profiles where id = $1', [id])).rows, [{ name: 'New learner' }])
})

test('whoever creates a group is its teacher, and gets a clear join code', async () => {
  assert.equal(group.name, 'Tuesday group')
  assert.match(group.join_code, /^[A-HJ-NP-Z2-9]{8}$/)
  assert.deepEqual(await as('tina', 'select role from memberships where user_id = auth.uid()'), [{ role: 'teacher' }])
})

test('only teachers create groups; anyone can switch, but only for themselves', async () => {
  const create = "select * from create_group('Mine')"
  const isTeacher = async (who: Person) => (await as<{ is_teacher: boolean }>(who, 'select is_teacher from profiles where id = auth.uid()'))[0]!.is_teacher
  assert.deepEqual([await isTeacher('tina'), await isTeacher('sam')], [true, false])
  await assert.rejects(as('sam', create), /Only teachers can create groups/)

  await as('tina', 'update profiles set is_teacher = true')
  assert.equal(await isTeacher('sam'), false)

  const sasha = '00000000-0000-0000-0000-000000000008'
  await db.query('insert into auth.users values ($1, $2)', [sasha, { name: 'Sasha', is_teacher: 'maybe' }])
  await assert.rejects(run(sasha, create), /Only teachers can create groups/)
  await run(sasha, 'update profiles set is_teacher = true where id = auth.uid()')
  assert.equal((await run<Group>(sasha, create))[0]!.name, 'Mine')
  await run(sasha, 'update profiles set is_teacher = false where id = auth.uid()')
  assert.deepEqual(await run(sasha, 'select role from memberships'), [{ role: 'teacher' }])
})

test('the app is in Bulgarian until someone picks English, and only for themselves', async () => {
  const language = async (who: string) => (await run<{ language: string }>(who, 'select language from profiles where id = auth.uid()'))[0]!.language
  assert.equal(await language(people.sam), 'bg')
  await as('sam', "update profiles set language = 'en' where id = auth.uid()")
  await as('sam', "update profiles set language = 'en' where id = $1", [people.sue])
  assert.deepEqual([await language(people.sam), await language(people.sue)], ['en', 'bg'])
  await assert.rejects(as('sam', "update profiles set language = 'de' where id = auth.uid()"), /check constraint/)

  const [ed, xi] = ['00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000012']
  await db.query('insert into auth.users values ($1, $2), ($3, $4)', [ed, { name: 'Ed', language: 'en' }, xi, { name: 'Xi', language: 'xx' }])
  assert.deepEqual([await language(ed), await language(xi)], ['en', 'bg'])
})

test('people who already taught a group before this choice existed become teachers', async () => {
  const sql = readFileSync(join(supabaseFolder, 'migrations', readdirSync(join(supabaseFolder, 'migrations')).find((f) => f.endsWith('_teachers.sql'))!), 'utf8')
  const backfill = /^update public\.profiles[^;]+;/m.exec(sql)![0]
  await db.transaction(async (tx) => {
    await tx.exec('update profiles set is_teacher = false')
    await tx.exec(backfill)
    const { rows } = await tx.query<{ name: string }>("select name from profiles where is_teacher and name in ('tina', 'olga', 'sam', 'sue') order by name")
    assert.deepEqual(rows.map((p) => p.name), ['olga', 'tina'])
    await tx.rollback()
  })
})

test('join codes work in lower case and with spaces or dashes; wrong ones are refused', async () => {
  const typed = ` ${group.join_code.slice(0, 4).toLowerCase()}-${group.join_code.slice(4)} `
  assert.equal((await as<Group>('sam', 'select * from join_group($1)', [typed]))[0]!.id, group.id)
  await assert.rejects(as('sam', "select * from join_group('NOPE')"), /No group has that code/)
})

test('a teacher who uses their own code stays the teacher', async () => {
  await as('tina', 'select * from join_group($1)', [group.join_code])
  assert.deepEqual(await as('tina', 'select role from memberships where user_id = auth.uid()'), [{ role: 'teacher' }])
})

test('teachers see their students; students see their teacher but not each other; outsiders see nobody', async () => {
  assert.deepEqual(await names('tina'), ['sam', 'sue', 'tina'])
  assert.deepEqual(await names('sam'), ['sam', 'tina'])
  assert.deepEqual(await names('olga'), ['olga'])
  assert.deepEqual(await as('olga', 'select name from groups'), [{ name: 'Other group' }])
})

test('nobody can add or promote themselves', async () => {
  const add = "insert into memberships (group_id, user_id, role) values ($1, auth.uid(), 'teacher')"
  await assert.rejects(as('olga', add, [group.id]), /permission denied/)
  await assert.rejects(as('sam', "update memberships set role = 'teacher'"), /permission denied/)
})

test('people change only their own name, and only teachers rename a group', async () => {
  await as('sam', "update profiles set name = 'Samuel'")
  assert.deepEqual(await names('tina'), ['Samuel', 'sue', 'tina'])
  await as('sam', "update groups set name = 'Hacked'")
  assert.deepEqual(await as('tina', 'select name from groups'), [{ name: 'Tuesday group' }])
  await as('tina', "update groups set name = 'Wednesday group'")
  assert.deepEqual(await as('sam', 'select name from groups'), [{ name: 'Wednesday group' }])
  await assert.rejects(as('tina', "update groups set join_code = 'AAAA'"), /permission denied/)
})

test('students can leave, teachers can remove students, and nobody can remove the teacher', async () => {
  await as('sam', 'delete from memberships')
  assert.deepEqual(await names('tina'), ['sue', 'tina'])
  await as('olga', "delete from memberships where role = 'student'")
  assert.deepEqual(await names('tina'), ['sue', 'tina'])
  await as('tina', 'delete from memberships')
  assert.deepEqual(await names('tina'), ['tina'])
  assert.deepEqual(await names('sue'), ['sue'])
})

test('visitors who are not signed in get nothing', async () => {
  for (const table of ['profiles', 'groups', 'memberships']) await assert.rejects(as(null, `select * from ${table}`), /permission denied/)
  await assert.rejects(as(null, "select * from create_group('x')"), /permission denied/)
  await assert.rejects(as(null, "select * from join_group('x')"), /permission denied/)
})
