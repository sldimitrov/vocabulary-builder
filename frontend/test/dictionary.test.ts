// Loads the real English dictionary the way load.sql does, then checks searching, word pages and access.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { before, describe, test } from 'node:test'
import type { WordDetails, WordHit } from '../src/lib/queries.ts'
import { startDatabase, supabaseFolder } from './fake-supabase.ts'

const someone = '00000000-0000-0000-0000-000000000001'
const root = join(supabaseFolder, '..')
const script = readFileSync(join(supabaseFolder, 'dictionary', 'load.sql'), 'utf8')
const missing = existsSync(join(supabaseFolder, 'dictionary', 'data', 'relations.csv'))
  ? false
  : 'run "node supabase/dictionary/build.mts" in the project folder first'

describe('dictionary', { skip: missing }, () => {
  let database: Awaited<ReturnType<typeof startDatabase>>
  const search = (query: string) => database.as<WordHit>(someone, 'select * from search_words($1)', [query])
  const details = async (id: string) =>
    (await database.as<{ word: WordDetails | null }>(someone, 'select word_details($1) as word', [id]))[0]!.word

  /** load.sql is written for psql; PGlite takes the files as blobs instead. */
  async function load() {
    for (const part of script.replace(/^--.*$/gm, '').split(/^(\\.*)$/m)) {
      const copy = /^\\copy (.+) from '(.+)' csv/.exec(part)
      if (copy) await database.db.query(`copy ${copy[1]} from '/dev/blob' csv`, [], { blob: new Blob([readFileSync(join(root, copy[2]!))]) })
      else if (!part.startsWith('\\') && part.trim()) await database.db.exec(part)
    }
  }

  before(async () => {
    database = await startDatabase()
    await load()
  })

  test('has the whole of English', async () => {
    const { rows } = await database.db.query<{ words: number; teachable: number }>(
      'select count(*)::int as words, count(*) filter (where teachable)::int as teachable from words',
    )
    assert.ok(rows[0]!.words > 130_000 && rows[0]!.teachable > 20_000, JSON.stringify(rows[0]))
  })

  test('teaches everyday words, in every level, and leaves out rude ones', async () => {
    const { rows } = await database.db.query<{ id: string; level: number; rude: boolean }>(
      `select w.id, w.level, s.sensitive as rude from words w join synsets s on s.id = w.main_synset where w.teachable`,
    )
    const taught = new Set(rows.map((w) => w.id))
    for (const id of ['go:v', 'like:v', 'male:a', 'female:n', 'house:n', 'smartphone:n', 'app:n']) assert.ok(taught.has(`en:${id}`), id)
    for (const id of ['house:v', 'jimmy:n', 'laying:n', 'fucker:n', 'penis:n', 'oppa:n']) assert.ok(!taught.has(`en:${id}`), id)
    for (const level of [1, 2, 3, 4, 5, 6]) assert.ok(rows.filter((w) => w.level === level).length > 500, `level ${level}`)
    const rude = rows.filter((w) => w.rude).map((w) => w.id)
    assert.deepEqual(rude, ['en:unpleasant:a']) // its explanation says "offensive"; allowed in corrections.mts
  })

  test('has modern words and meanings', async () => {
    assert.match((await search('online'))[0]!.gloss, /computer network/)
    assert.equal((await search('go'))[0]!.id, 'en:go:v') // not the adjective, as in "all systems go"
    assert.match((await search('selfie'))[0]!.gloss, /photo/)
  })

  test('finds words as you type, exact match first, then common ones', async () => {
    const lemmas = (await search('beaut')).map((w) => w.lemma)
    assert.deepEqual(lemmas.slice(0, 2), ['beaut', 'beautiful']) // "beaut" is a word too
    assert.ok(lemmas.includes('beauty') && lemmas.length <= 20)
    const [first] = await search('lend')
    assert.deepEqual([first!.id, first!.pos], ['en:lend:v', 'v'])
    assert.ok(first!.gloss.length > 5)
  })

  test('forgives capitals, spaces and accents, and finds phrases', async () => {
    assert.equal((await search('  Café '))[0]!.lemma, 'cafe')
    assert.equal((await search('look forward'))[0]!.lemma, 'look forward')
  })

  test('odd input is just text', async () => {
    for (const query of ['', '   ', '%', "'; drop table words; --"]) assert.deepEqual(await search(query), [])
  })

  test('a word page has meanings, synonyms, near-synonyms and opposites', async () => {
    const word = (await details('en:beautiful:a'))!
    const all = (kind: 'similar' | 'antonyms') => word.senses.flatMap((s) => s[kind].map((w) => w.lemma))
    assert.equal(word.lemma, 'beautiful')
    assert.ok(all('similar').includes('gorgeous'), all('similar').join())
    assert.ok(all('antonyms').includes('ugly'), all('antonyms').join())
    const purchase = (await details('en:buy:v'))!.senses[0]!
    assert.ok(purchase.synonyms.some((w) => w.lemma === 'purchase'))
  })

  test('shows at most six meanings, and says how many are left', async () => {
    const run = (await details('en:run:v'))!
    assert.equal(run.senses.length, 6)
    assert.ok(run.moreSenses > 10)
    assert.equal(await details('en:nonsense-word:n'), null)
  })

  test('loading again keeps every word in place', async () => {
    const count = 'select (select count(*) from words) + (select count(*) from senses) + (select count(*) from relations) as n'
    const before = (await database.db.query(count)).rows
    await database.db.exec(`
      insert into words values ('en:dropped:n', 'en', 'dropped', 'dropped', 'n', 1, 1, true, (select main_synset from words limit 1));
      insert into senses select id, main_synset, 0 from words where id = 'en:dropped:n';
    `)
    await load()
    // A word that a newer edition no longer has keeps its page, but isn't taught.
    assert.equal((await details('en:dropped:n'))!.senses.length, 1)
    assert.deepEqual((await database.db.query("delete from words where id = 'en:dropped:n' returning teachable")).rows, [{ teachable: false }])
    assert.deepEqual((await database.db.query(count)).rows, before)
  })

  test('is fast enough to search while typing', async () => {
    for (const query of ['a', 'con', 'beautiful']) {
      const start = performance.now()
      await search(query)
      const ms = performance.now() - start
      assert.ok(ms < 500, `"${query}" took ${Math.round(ms)} ms`)
    }
  })

  test('only signed-in people can read it, and nobody can change it', async () => {
    await assert.rejects(database.as(null, 'select * from words limit 1'), /permission denied/)
    await assert.rejects(database.as(null, "select * from search_words('a')"), /permission denied/)
    await assert.rejects(database.as(null, "select word_details('en:buy:v')"), /permission denied/)
    await assert.rejects(database.as(someone, 'delete from words'), /permission denied/)
    await assert.rejects(database.as(someone, "update synsets set gloss = 'x'"), /permission denied/)
  })
})
