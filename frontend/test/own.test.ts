// Words people pick themselves, the placement, and keeping both away from the group's practice and its teacher.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { BadRequest, handle } from '../../supabase/functions/practice/practice.ts'
import { placementLevel, type PlacementWord, type Request, type Round, type Words } from '../../supabase/functions/practice/rules.ts'
import { startDatabase } from './fake-supabase.ts'

const { db, as, rpc } = await startDatabase()
const tina = '00000000-0000-0000-0000-000000000001' // teaches
const sam = '00000000-0000-0000-0000-000000000002' // student of Tina
const eva = '00000000-0000-0000-0000-000000000003' // learns alone
let group = ''
let list = ''

const send = (who: string, body: Request) => handle(rpc, who, body)
const practise = (who: string, words?: Words) => send(who, { action: 'start', mode: 'practice', words }) as Promise<Round>
const lemmas = (round: Round) => [...new Set(round.questions.map((q) => q.reveal.lemma))].sort()
/** Word number `i`: ten at each level, from A1 up. */
const name = (i: number) => String.fromCharCode(97 + (i % 26), 97 + ((i * 7) % 26), 97 + ((i * 11) % 26)) + i * 7919
const id = (i: number) => `en:${name(i)}:n`
const pick = (who: string, i: number) => as(who, 'insert into own_words (word_id, synset_id) values ($1, $2)', [id(i), `s${i}`])
const drop = (who: string, i: number) => as(who, 'select remove_own_word($1, $2)', [id(i), `s${i}`])
const give = (i: number) => as(tina, 'insert into list_items (list_id, group_id, word_id, synset_id) values ($1, $2, $3, $4)', [list, group, id(i), `s${i}`])
type Mine = { term: string; own: boolean; started: boolean; known: boolean }
const mine = async (who: string) => (await as<{ w: Mine[] }>(who, 'select my_words() as w'))[0]!.w
const summary = async (who: string) => (await as<{ s: Record<string, unknown> }>(who, 'select practice_summary() as s'))[0]!.s
const play = async (who: string, round: Round) => {
  for (const [at, q] of round.questions.entries()) await send(who, { action: 'answer', round: round.id, position: at, attempt: 0, given: q.answer })
  await send(who, { action: 'finish', round: round.id })
}

before(async () => {
  for (const [name, id] of [['Tina', tina], ['Sam', sam], ['Eva', eva]]) await db.query('insert into auth.users values ($1, $2)', [id, { name, is_teacher: id === tina }])
  for (let i = 0; i < 60; i++) {
    await db.query("insert into synsets (id, pos, gloss) values ($1, 'n', $2)", [`s${i}`, `meaning ${i}`])
    await db.query("insert into words values ($1, 'en', $2, $2, 'n', $3, $4, true, $5)", [id(i), name(i), i + 1, Math.floor(i / 10) + 1, `s${i}`])
    await db.query('insert into senses values ($1, $2, 0)', [id(i), `s${i}`])
  }
  const [created] = await as<{ id: string; join_code: string }>(tina, "select * from create_group('Tuesday')")
  group = created!.id
  await as(sam, 'select * from join_group($1)', [created!.join_code])
  list = (await as<{ id: string }>(tina, "insert into lists (group_id, title) values ($1, 'Unit 1') returning id", [group]))[0]!.id
  await give(0)
  await give(1)
})

test('group practice and own practice never mix', async () => {
  await pick(sam, 20)
  await pick(sam, 21)
  assert.deepEqual(await summary(sam), { due: 0, fresh: 4, own: { due: 0, fresh: 2 }, level: null, best: {} })
  const [fromGroup, own] = [await practise(sam, 'group'), await practise(sam, 'own')]
  assert.deepEqual(lemmas(fromGroup), [name(0), name(1)].sort())
  assert.deepEqual(lemmas(own), [name(20), name(21)].sort())
  assert.equal(lemmas(await practise(sam)).length, 4) // the app from before this change doesn't say which
  await play(sam, own)
  assert.deepEqual((await summary(sam)).own, { due: 0, fresh: 0 })
})

test('the teacher sees that they practised, but not their own words or level', async () => {
  await as(sam, 'update profiles set level = 3 where id = $1', [sam])
  const progress = (await as<{ p: { words: { term: string }[]; students: { days: string[]; words: object }[] } }>(tina, "select group_progress($1, 'UTC') as p", [group]))[0]!.p
  assert.deepEqual(progress.words.map((w) => w.term), [name(0), name(1)])
  assert.equal(progress.students[0]!.days.length, 1)
  assert.deepEqual(progress.students[0]!.words, {})
  assert.deepEqual(await as(tina, 'select * from own_words'), [])
  assert.equal((await as(tina, 'select name from profiles')).length, 2)
  for (const who of [tina, sam]) await assert.rejects(as(who, 'select level from profiles'), /permission denied/)
  assert.equal((await summary(sam)).level, 3)
})

test('a word that’s picked and then listed is learned once, and counts for the group', async () => {
  await give(20)
  assert.deepEqual((await mine(sam)).map((w) => [w.term, w.own]).sort(), [[name(20), false], [name(21), true]].sort())
  await db.exec("update cards set due_at = now() - interval '1 hour'")
  assert.ok(lemmas(await practise(sam, 'group')).includes(name(20)))
  const progress = (await as<{ p: { students: { words: object }[] } }>(tina, "select group_progress($1, 'UTC') as p", [group]))[0]!.p
  assert.deepEqual(Object.keys(progress.students[0]!.words), [`${id(20)} s20`])
})

test('removing a word stops it, except when it’s on a group’s list', async () => {
  await drop(sam, 20)
  await drop(sam, 21)
  assert.deepEqual((await mine(sam)).map((w) => w.term), [name(20)])
  await drop(eva, 20) // someone else’s stays
  assert.equal((await mine(sam)).length, 1)
})

test('words can only be picked for yourself', async () => {
  await assert.rejects(as(eva, 'insert into own_words (user_id, word_id, synset_id) values ($1, $2, $3)', [sam, id(5), 's5']), /permission denied/)
  await assert.rejects(as(null, 'select * from own_words'), /permission denied/)
  for (const call of ['remove_own_word(null, null)', 'placement_words()']) await assert.rejects(as(null, `select ${call}`), /permission denied/)
  for (const call of [`suggest_words('${eva}', 1, 5)`, `practice_level('${eva}')`, `save_placement('${eva}', 1, '{}', '{}')`]) {
    await assert.rejects(as(eva, `select ${call}`), /permission denied/)
  }
  await as(eva, 'update profiles set level = 6 where id = $1', [sam])
  assert.equal((await summary(sam)).level, 3)
  await assert.rejects(as(eva, 'update profiles set level = 7 where id = $1', [eva]), /check constraint/)
})

test('the level is the first one where they know less than 70% of the words', () => {
  const shown: PlacementWord[] = Array.from({ length: 48 }, (_, i) => ({ wordId: `w${i}`, level: Math.floor(i / 8) + 1 }))
  const knowing = (...counts: number[]) => placementLevel(shown, new Set(counts.flatMap((n, level) => Array.from({ length: n }, (_, i) => `w${level * 8 + i}`))))
  assert.equal(knowing(), 1)
  assert.equal(knowing(5), 1)
  assert.equal(knowing(6), 2)
  assert.equal(knowing(8, 8, 6, 2), 4)
  assert.equal(knowing(2, 8, 8), 1) // knowing hard words doesn’t make up for the easy ones
  assert.equal(knowing(8, 8, 8, 8, 8, 8), 6)
})

test('placement: eight words a level, then new words from that level, never one they know', async () => {
  assert.equal((await practise(eva, 'own')).id, '') // no level and no words yet
  const shown = (await as<{ w: PlacementWord[] }>(eva, 'select placement_words() as w'))[0]!.w
  assert.equal(shown.length, 48)
  assert.deepEqual(shown.map((w) => w.level), shown.map((w) => w.level).sort())
  const known = shown.filter((w) => w.level <= 2).map((w) => w.wordId)
  assert.deepEqual(await send(eva, { action: 'place', shown, known }), { level: 3 })
  assert.equal((await mine(eva)).filter((w) => w.known).length, 16)

  const round = await practise(eva, 'own')
  assert.equal(round.intros.length, 5)
  assert.ok(round.intros.every((w) => w.word.wordId && !known.includes(w.word.wordId)))
  const levels = (await db.query<{ level: number }>('select level from words where lemma = any ($1)', [lemmas(round)])).rows
  assert.ok(levels.every((w) => w.level === 3))
  await play(eva, round)
  assert.equal((await mine(eva)).length, 21)
})

test('picked words come before suggested ones, and words that are due before both', async () => {
  await pick(eva, 55)
  const round = await practise(eva, 'own')
  assert.equal(round.intros.length, 5)
  assert.equal(round.intros[0]!.lemma, name(55))
  await db.query("update cards set due_at = now() - interval '1 hour' where user_id = $1", [eva]) // 21 of them
  assert.deepEqual((await practise(eva, 'own')).intros.map((w) => w.lemma), [name(55)])
  assert.deepEqual((await practise(eva, 'group')).questions, [])
})

test('doing the placement again changes the level, but not words in practice', async () => {
  const before = (await db.query('select * from cards where user_id = $1 order by id', [eva])).rows
  const word = before.find((c) => (c as { status: string }).status === 'learning') as { word_id: string }
  assert.deepEqual(await send(eva, { action: 'place', shown: [{ wordId: word.word_id, level: 1 }], known: [word.word_id] }), { level: 2 })
  assert.deepEqual((await db.query('select * from cards where user_id = $1 order by id', [eva])).rows, before)
  for (const bad of [{ shown: 'x', known: [] }, { shown: [{ wordId: 'a', level: 9 }], known: [] }, { shown: [], known: [1] }]) {
    await assert.rejects(handle(rpc, eva, { action: 'place', ...bad }), BadRequest)
  }
  await assert.rejects(handle(rpc, eva, { action: 'start', mode: 'practice', words: 'all' }), BadRequest)
})
