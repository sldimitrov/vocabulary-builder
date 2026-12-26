// Plays whole rounds against the real migrations: what gets asked, saved and scored, and who can touch it.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { BadRequest, handle } from '../../supabase/functions/practice/practice.ts'
import type { Mode, Question, Request, Result, Round } from '../../supabase/functions/practice/rules.ts'
import { startDatabase } from './fake-supabase.ts'

const { db, as, rpc } = await startDatabase()
const tina = '00000000-0000-0000-0000-000000000001' // teaches
const sam = '00000000-0000-0000-0000-000000000002' // student of Tina
const eva = '00000000-0000-0000-0000-000000000003' // learns alone

const send = (who: string, body: Request) => handle(rpc, who, body)
const start = (who: string, mode: Mode) => send(who, { action: 'start', mode }) as Promise<Round>
const answer = (who: string, round: string, position: number, given: string, attempt = 0) => send(who, { action: 'answer', round, position, attempt, given })
const finish = (who: string, round: string) => send(who, { action: 'finish', round }) as Promise<Result>
const term = (question: Question) => question.reveal.lemma
const cards = async () =>
  (await db.query<{ word: string; status: string; days: number; lapses: number }>(`
    select coalesce(w.lemma, u.term) as word, c.status, c.interval_days as days, c.lapses
    from cards c left join words w on w.id = c.word_id left join custom_words u on u.id = c.custom_word_id
    where c.user_id = '${sam}' order by 1`)).rows

before(async () => {
  for (const [name, id] of [['Tina', tina], ['Sam', sam], ['Eva', eva]]) await db.query('insert into auth.users values ($1, $2)', [id, { name, is_teacher: id === tina }])
  // Fifteen unrelated pairs of synonyms, plus plenty of words for wrong options. Digits keep them from looking like spelling variants.
  const names = Array.from({ length: 60 }, (_, i) => String.fromCharCode(97 + (i % 26), 97 + ((i * 7) % 26), 97 + ((i * 11) % 26)) + i * 7919)
  for (const [i, name] of names.entries()) {
    const synset = i < 30 ? `s${i % 15}` : `s${i}`
    await db.query("insert into synsets (id, pos, gloss) values ($1, 'n', $2) on conflict do nothing", [synset, `meaning ${synset}`])
    await db.query("insert into words values ($1, 'en', $2, $2, 'n', $3, 2, true, $4)", [`en:${name}:n`, name, i + 1, synset])
    await db.query('insert into senses values ($1, $2, 0)', [`en:${name}:n`, synset])
  }
  const [group] = await as<{ id: string; join_code: string }>(tina, "select * from create_group('Tuesday')")
  await as(sam, 'select * from join_group($1)', [group!.join_code])
  const list = async (title: string, due: string | null) =>
    (await as<{ id: string }>(tina, 'insert into lists (group_id, title, due_on) values ($1, $2, $3) returning id', [group!.id, title, due]))[0]!.id
  const [later, urgent] = [await list('Later', null), await list('Urgent', new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10))]
  const add = 'insert into list_items (list_id, group_id, word_id, synset_id) values ($1, $2, $3, $4)'
  for (const i of [0, 1, 2]) await as(tina, add, [later, group!.id, `en:${names[i]}:n`, `s${i}`])
  for (const i of [3, 4, 5]) await as(tina, add, [urgent, group!.id, `en:${names[i]}:n`, `s${i}`])
  const [custom] = await as<{ id: string }>(tina, `
    insert into custom_words (group_id, term, explanation, example)
    values ($1, 'piece of cake', 'something very easy', 'The test was a piece of cake.') returning id`, [group!.id])
  await as(tina, 'insert into list_items (list_id, group_id, custom_word_id) values ($1, $2, $3)', [urgent, group!.id, custom!.id])
})

test('a session introduces five new words, the urgent list first, and asks each in two ways', async () => {
  assert.deepEqual((await as(sam, 'select practice_summary() as s'))[0], { s: { due: 0, fresh: 7, own: { due: 0, fresh: 0 }, level: null, best: {} } })
  const round = await start(sam, 'practice')
  assert.equal(round.intros.length, 5)
  assert.ok(round.intros.some((i) => i.lemma === 'piece of cake'))
  assert.equal(round.questions.length, 10)
  for (const { lemma } of round.intros) {
    const kinds = round.questions.filter((q) => term(q) === lemma).map((q) => q.kind)
    assert.equal(new Set(kinds).size, 2, lemma)
  }

  // One already known, one missed and then right, the rest right.
  const [known, missed] = [round.intros[0]!, round.intros[1]!]
  await send(sam, { action: 'known', round: round.id, word: known.word })
  for (const [at, question] of round.questions.entries()) {
    if (term(question) === known.lemma) continue
    const wrong = term(question) === missed.lemma
    assert.deepEqual(await answer(sam, round.id, at, wrong ? 'nonsense' : question.answer), { correct: !wrong })
    if (wrong) await answer(sam, round.id, at, question.answer, 1)
  }
  const result = await finish(sam, round.id)
  assert.deepEqual([result.correct, result.total, result.score], [6, 8, null])

  const saved = await cards()
  assert.equal(saved.length, 5)
  assert.deepEqual(saved.find((c) => c.word === known.lemma), { word: known.lemma, status: 'known', days: 60, lapses: 0 })
  assert.deepEqual(saved.find((c) => c.word === missed.lemma), { word: missed.lemma, status: 'learning', days: 0, lapses: 2 })
  assert.equal(saved.filter((c) => c.days === 1).length, 3)
  assert.deepEqual((await as(sam, 'select practice_summary() as s'))[0], { s: { due: 0, fresh: 2, own: { due: 0, fresh: 0 }, level: null, best: {} } })
})

test('my words: everything practised so far, and only your own', async () => {
  const mine = async (who: string) => (await as<{ w: { term: string; meaning: string; known: boolean }[] }>(who, 'select my_words() as w'))[0]!.w
  const words = await mine(sam)
  assert.deepEqual(words.map((w) => w.term).sort(), (await cards()).map((c) => c.word).sort())
  assert.equal(words.filter((w) => w.known).length, 1)
  assert.equal(words.find((w) => w.term === 'piece of cake')?.meaning, 'something very easy')
  assert.deepEqual([await mine(tina), await mine(eva)], [[], []])
  await assert.rejects(as(null, 'select my_words()'), /permission denied/)
})

test('words that are due come back, and stay after their list is deleted', async () => {
  await db.exec("update cards set due_at = now() - interval '1 hour'")
  await as(tina, "delete from lists where title = 'Urgent'")
  const round = await start(sam, 'practice')
  assert.equal(round.intros.length, 2)
  assert.equal(round.questions.length, 2 * 2 + 5)
})

test('an answer sent twice counts once', async () => {
  await db.exec("update cards set due_at = now() - interval '1 hour', lapses = 0")
  const round = await start(sam, 'practice')
  const at = round.questions.findIndex((q) => !round.intros.some((i) => i.lemma === term(q)))
  await answer(sam, round.id, at, 'nonsense')
  await answer(sam, round.id, at, 'nonsense')
  assert.equal((await cards()).find((c) => c.word === term(round.questions[at]!))!.lapses, 1)
})

test('sprint: the server keeps the score and remembers the best', async () => {
  const play = async (right: number) => {
    const round = await start(sam, 'sprint')
    for (let i = 0; i < right; i++) await answer(sam, round.id, i, round.questions[i]!.answer)
    await answer(sam, round.id, right, 'nonsense')
    return finish(sam, round.id)
  }
  const first = await play(6)
  assert.deepEqual([first.score, first.best, first.correct, first.total], [70, null, 6, 7])
  const second = await play(2)
  assert.deepEqual([second.score, second.best], [20, 70])
  assert.deepEqual((await as<{ s: { best: object } }>(sam, 'select practice_summary() as s'))[0]!.s.best, { sprint: 70 })
})

test('sprint answers after the minute do not score', async () => {
  const round = await start(sam, 'sprint')
  await answer(sam, round.id, 0, round.questions[0]!.answer)
  await db.query("update rounds set created_at = now() - interval '2 minutes' where id = $1", [round.id])
  assert.equal((await finish(sam, round.id)).score, 0)
})

test('match: every pair has to be found, and a mix-up costs one miss', async () => {
  const round = await start(sam, 'match')
  assert.equal(round.questions.length, 6)
  const [a, b] = round.questions as [Question, Question]
  await answer(sam, round.id, 0, b.answer)
  await answer(sam, round.id, 1, a.prompt)
  await assert.rejects(finish(sam, round.id), /Not every pair/)
  for (const [i, pair] of round.questions.entries()) await answer(sam, round.id, i, pair.answer, i < 2 ? 1 : 0)
  const result = await finish(sam, round.id)
  assert.deepEqual([result.score, result.correct, result.total], [300 - result.seconds * 3 - 15, 4, 6])
})

test('spelling: eight typed words, the person’s own among them', async () => {
  const round = await start(sam, 'spelling')
  assert.equal(round.questions.length, 8)
  assert.ok(round.questions.every((q) => q.options.length === 0))
  await answer(sam, round.id, 0, round.questions[0]!.answer)
  assert.equal((await finish(sam, round.id)).score, 10)
})

test('someone without lists can play, but has nothing to practise; games add no cards', async () => {
  assert.deepEqual(await start(eva, 'practice'), { id: '', mode: 'practice', intros: [], questions: [] })
  const round = await start(eva, 'sprint')
  assert.ok(round.questions.length > 0)
  await answer(eva, round.id, 0, round.questions[0]!.answer)
  assert.deepEqual((await db.query('select 1 from cards where user_id = $1', [eva])).rows, [])
})

test('a finished round is closed, keeps no questions, and gives the same result again', async () => {
  const round = await start(sam, 'sprint')
  await answer(sam, round.id, 0, round.questions[0]!.answer)
  const result = await finish(sam, round.id)
  assert.deepEqual(await finish(sam, round.id), result)
  await assert.rejects(answer(sam, round.id, 1, 'x'), /over, or not yours/)
  assert.deepEqual((await db.query('select questions from rounds where id = $1', [round.id])).rows, [{ questions: null }])
})

test('nobody can play someone else’s round, or send nonsense', async () => {
  const round = await start(sam, 'sprint')
  await assert.rejects(answer(eva, round.id, 0, 'x'), /not yours/)
  await assert.rejects(finish(eva, round.id), /No such round/)
  const bad = [null, [], {}, { action: 'start', mode: 'cheat' }, { action: 'answer', round: 'x' }, { action: 'answer', round: round.id, position: 999, attempt: 0, given: 'x' },
    { action: 'answer', round: round.id, position: 0, attempt: -1, given: 'x' }, { action: 'known', round: round.id, word: round.questions[0]!.word }]
  for (const body of bad) await assert.rejects(handle(rpc, sam, body), BadRequest, JSON.stringify(body))
})

test('the app cannot read or write results itself', async () => {
  for (const who of [sam, tina, null]) {
    for (const table of ['cards', 'rounds', 'answers']) await assert.rejects(as(who, `select * from ${table}`), /permission denied/)
    await assert.rejects(as(who, "select save_card($1, '{}', '{}')", [sam]), /permission denied/)
    await assert.rejects(as(who, 'select practice_queue($1)', [sam]), /permission denied/)
  }
  await assert.rejects(as(null, 'select practice_summary()'), /permission denied/)
})

test('a group’s own words disappear for someone who leaves it', async () => {
  await db.exec("update cards set due_at = now() - interval '1 hour'")
  await as(sam, 'delete from memberships')
  const round = await start(sam, 'practice')
  assert.equal(round.intros.length, 0)
  assert.ok(round.questions.length > 0 && round.questions.every((q) => q.word.wordId))
  assert.ok((await as<{ w: { wordId: string | null }[] }>(sam, 'select my_words() as w'))[0]!.w.every((w) => w.wordId))
})
