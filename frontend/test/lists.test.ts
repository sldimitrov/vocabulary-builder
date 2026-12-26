// Checks who can see and change word lists.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { startDatabase } from './fake-supabase.ts'

const { db, as: run } = await startDatabase()

const people = {
  tina: '00000000-0000-0000-0000-000000000001', // teaches
  sam: '00000000-0000-0000-0000-000000000002', // student of Tina
  olga: '00000000-0000-0000-0000-000000000004', // teaches someone else
}
type Person = keyof typeof people
const as = <T>(who: Person | null, sql: string, params?: unknown[]) => run<T>(who && people[who], sql, params)

let group: string
let otherGroup: string
let list: string

const addList = async (who: Person, groupId: string, title: string) =>
  (await as<{ id: string }>(who, 'insert into lists (group_id, title) values ($1, $2) returning id', [groupId, title]))[0]!.id
const addCustom = async (who: Person, groupId: string, term: string) =>
  (await as<{ id: string }>(who, "insert into custom_words (group_id, term, explanation) values ($1, $2, 'x') returning id", [groupId, term]))[0]!.id
const addWord = 'insert into list_items (list_id, group_id, word_id, synset_id) values ($1, $2, $3, $4)'
const putCustom = 'insert into list_items (list_id, group_id, custom_word_id) values ($1, $2, $3)'

before(async () => {
  for (const [name, id] of Object.entries(people)) await db.query('insert into auth.users values ($1, $2)', [id, { name, is_teacher: name === 'tina' || name === 'olga' }])
  await db.exec(`
    insert into synsets (id, pos, gloss) values ('s1', 'n', 'land beside water'), ('s2', 'n', 'a place that keeps money');
    insert into words values ('en:bank:n', 'en', 'bank', 'bank', 'n', 900, 1, true, 's1');
  `)
  type Group = { id: string; join_code: string }
  const [tinas] = await as<Group>('tina', "select * from create_group('Tuesday group')")
  otherGroup = (await as<Group>('olga', "select * from create_group('Other group')"))[0]!.id
  group = tinas!.id
  await as('sam', 'select * from join_group($1)', [tinas!.join_code])
  list = await addList('tina', group, 'Unit 4')
})

test('a teacher gives a group a list, with the meaning they picked and words of their own', async () => {
  await as('tina', addWord, [list, group, 'en:bank:n', 's2'])
  await as('tina', putCustom, [list, group, await addCustom('tina', group, 'piece of cake')])
  const seen = await as('sam', `
    select l.title, l.due_on, coalesce(w.lemma, c.term) as word, s.gloss
    from list_items i join lists l on l.id = i.list_id
    left join words w on w.id = i.word_id left join synsets s on s.id = i.synset_id left join custom_words c on c.id = i.custom_word_id
    order by i.id`)
  assert.deepEqual(seen, [
    { title: 'Unit 4', due_on: null, word: 'bank', gloss: 'a place that keeps money' },
    { title: 'Unit 4', due_on: null, word: 'piece of cake', gloss: null },
  ])
})

test('the same meaning goes on a list once, but another meaning of the word can join it', async () => {
  await assert.rejects(as('tina', addWord, [list, group, 'en:bank:n', 's2']), /duplicate key/)
  await as('tina', addWord, [list, group, 'en:bank:n', 's1'])
  await as('tina', "delete from list_items where synset_id = 's1'")
})

test('an item is a dictionary word with a meaning or a custom word, never half of each', async () => {
  const custom = await addCustom('tina', group, 'half')
  await assert.rejects(as('tina', addWord, [list, group, 'en:bank:n', null]), /check constraint/)
  await assert.rejects(
    as('tina', "insert into list_items (list_id, group_id, word_id, synset_id, custom_word_id) values ($1, $2, 'en:bank:n', 's1', $3)", [list, group, custom]),
    /check constraint/,
  )
})

test('only the teacher changes the list and its words', async () => {
  const custom = await addCustom('tina', group, 'by and large')
  await assert.rejects(addList('sam', group, 'Mine'), /row-level security/)
  await assert.rejects(addCustom('sam', group, 'mine'), /row-level security/)
  await assert.rejects(as('sam', putCustom, [list, group, custom]), /row-level security/)
  for (const table of ['lists', 'custom_words', 'list_items']) {
    assert.deepEqual(await as('sam', `delete from ${table} returning id`), [])
  }
  await as('sam', "update lists set title = 'Hacked'")
  await as('sam', "update custom_words set explanation = 'Hacked'")
  assert.deepEqual(await as('tina', "select 1 from lists where title = 'Hacked' union all select 1 from custom_words where explanation = 'Hacked'"), [])

  await as('tina', "update lists set title = 'Unit 5', due_on = '2027-01-14'")
  assert.deepEqual(await as('sam', 'select title, due_on::text from lists'), [{ title: 'Unit 5', due_on: '2027-01-14' }])
})

test('other teachers see nothing, and groups cannot be mixed', async () => {
  for (const table of ['lists', 'custom_words', 'list_items']) assert.deepEqual(await as('olga', `select * from ${table}`), [])
  await assert.rejects(addList('olga', group, 'Not mine'), /row-level security/)
  // Not even by naming your own group for someone else's list or word.
  await assert.rejects(as('olga', addWord, [list, otherGroup, 'en:bank:n', 's1']), /foreign key/)
  const tinas = await addCustom('tina', group, 'secret')
  await assert.rejects(as('olga', putCustom, [await addList('olga', otherGroup, 'Mine'), otherGroup, tinas]), /foreign key/)
  await assert.rejects(as('tina', 'update lists set group_id = $1', [otherGroup]), /permission denied/)
})

test('deleting a list keeps the custom words; leaving the group hides everything', async () => {
  const extra = await addList('tina', group, 'Short')
  const custom = await addCustom('tina', group, 'kept')
  await as('tina', putCustom, [extra, group, custom])
  await as('tina', 'delete from lists where id = $1', [extra])
  assert.equal((await as('tina', 'select 1 from custom_words where id = $1', [custom])).length, 1)
  assert.equal((await as('tina', 'select 1 from list_items where custom_word_id = $1', [custom])).length, 0)
  await as('sam', 'delete from memberships')
  for (const table of ['lists', 'custom_words', 'list_items']) assert.deepEqual(await as('sam', `select * from ${table}`), [])
})

test('visitors who are not signed in get nothing', async () => {
  for (const table of ['lists', 'custom_words', 'list_items']) await assert.rejects(as(null, `select * from ${table}`), /permission denied/)
})
