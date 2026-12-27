// The owner's weekly numbers, supabase/queries/weekly_numbers.sql.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { before, test } from 'node:test'
import type { MyList } from '../src/lib/practice.ts'
import { startDatabase } from './fake-supabase.ts'

const { db, as } = await startDatabase()
const query = readFileSync(new URL('../../supabase/queries/weekly_numbers.sql', import.meta.url), 'utf8')
const [tina, sam, sue, eva] = [1, 2, 3, 4].map((n) => `00000000-0000-0000-0000-00000000000${n}`) as [string, string, string, string]
type Row = Record<string, string | number | null>

/** Noon in Bulgaria, `day` days after the Monday `weeksAgo` weeks ago. */
const at = (weeksAgo: number, day: number) =>
  `((date_trunc('week', now() at time zone 'Europe/Sofia') + interval '${day - weeksAgo * 7} days 12 hours') at time zone 'Europe/Sofia')`

async function round(who: string, mode: string, when: string, answers: [word: number, kind: string, correct: boolean][], finished = true) {
  const { rows } = await db.query<{ id: string }>(`insert into rounds (user_id, mode, created_at, finished_at) values ($1, $2, ${when}, ${finished ? when : 'null'}) returning id`, [who, mode])
  for (const [position, [n, kind, correct]] of answers.entries()) {
    await db.query(`insert into answers (user_id, round_id, position, attempt, word_id, synset_id, kind, given, correct, created_at) values ($1, $2, $3, 0, $4, $5, $6, 'x', $7, ${when})`, [who, rows[0]!.id, position, `w${n}`, `s${n}`, kind, correct])
  }
}
const card = (who: string, n: number, when: string) =>
  db.query(`insert into cards (user_id, word_id, synset_id, status, interval_days, ease, lapses, due_at, created_at) values ($1, $2, $3, 'learning', 1, 2, 0, now(), ${when})`, [who, `w${n}`, `s${n}`])

let rows: Row[]
before(async () => {
  for (const [name, id] of [['Tina', tina], ['Sam', sam], ['Sue', sue], ['Eva', eva]] as const) await db.query('insert into auth.users values ($1, $2)', [id, { name, is_teacher: id === tina }])
  await db.exec(`
    insert into synsets (id, pos, gloss) select 's' || i, 'n', 'meaning ' || i from generate_series(0, 9) i;
    insert into words select 'w' || i, 'en', 'word' || chr(97 + i), 'word' || chr(97 + i), 'n', i, 2, true, 's' || i from generate_series(0, 9) i;`)
  const [group] = await as<{ id: string; join_code: string }>(tina, "select * from create_group('Tuesday')")
  for (const who of [sam, sue]) await as(who, 'select * from join_group($1)', [group!.join_code])
  const [list] = await as<{ id: string }>(tina, "insert into lists (group_id, title) values ($1, 'Food') returning id", [group!.id])
  for (const n of [0, 1, 2]) await as(tina, 'insert into list_items (list_id, group_id, word_id, synset_id) values ($1, $2, $3, $4)', [list!.id, group!.id, `w${n}`, `s${n}`])
  await db.exec(`
    update profiles set created_at = ${at(8, 1)};
    update profiles set created_at = ${at(1, 6)} where id = '${eva}';
    update lists set created_at = ${at(8, 1)};`)

  // Sam joined on Tuesday 8 weeks ago: practises that week on two days, comes back in week 1 and week 4.
  for (const n of [0, 1]) await card(sam, n, at(8, 1))
  await round(sam, 'practice', at(8, 1), [[0, 'meaning', true], [1, 'meaning', true]])
  await round(sam, 'practice', at(8, 3), [[0, 'word', true], [1, 'word', false]])
  await round(sam, 'match', at(8, 3), [], false)
  await round(sam, 'practice', at(7, 1), [[5, 'word', true]], false)
  await round(sam, 'practice', at(4, 1), [], true)
  await round(sam, 'sprint', at(4, 1), [[5, 'synonym', true]])
  // Sue only practises on the first day. Tina's own practice doesn't count.
  await round(sue, 'practice', at(8, 1), [[7, 'meaning', true]])
  await round(tina, 'practice', at(8, 1), [[0, 'meaning', true]])
  await card(tina, 0, at(8, 1))
  rows = (await db.query<Row>(query)).rows
})

test('one row for every week since the first account, newest first', () => {
  assert.equal(rows.length, 9)
  assert.match(String(rows[0]!['week from']), /^\d{4}-\d\d-\d\d \(so far\)$/)
  assert.match(String(rows[1]!['week from']), /^\d{4}-\d\d-\d\d$/)
  assert.equal(rows[0]!['students who practised'], 0)
})

test('the first week counts students, rounds, words and lists, but not the teacher', () => {
  const { 'week from': _, ...first } = rows[8]!
  assert.deepEqual(first, {
    'students who practised': 2, 'on 2 or more days': 1, 'new students': 2, 'of them, back in week 1': 1, 'of them, back in week 4': 1,
    'practice: opened / begun / finished': '3 / 3 / 3', 'synonym sprint': '0 / 0 / 0', match: '1 / 0 / 0', spelling: '0 / 0 / 0',
    'words started': 2, 'of them, ready today': 1, 'lists added': 1, 'students who practised list words': 1,
  })
})

test('unfinished rounds, words on no list, and practice with only known words', () => {
  assert.equal(rows[7]!['practice: opened / begun / finished'], '1 / 1 / 0')
  assert.equal(rows[7]!['students who practised list words'], 0)
  assert.equal(rows[4]!['practice: opened / begun / finished'], '1 / 1 / 1')
  assert.equal(rows[4]!['synonym sprint'], '1 / 1 / 1')
})

test('coming back stays empty until there has been time for it', () => {
  // Eva joined last Sunday, so her week 1 is never over yet, whatever day this runs.
  assert.deepEqual([rows[1]!['new students'], rows[1]!['of them, back in week 1'], rows[1]!['of them, back in week 4']], [1, null, null])
})

test('ready means the same as on the student’s own bar', async () => {
  const [own] = await as<{ l: MyList[] }>(sam, "select my_lists('Europe/Sofia') as l")
  assert.equal(rows.reduce((sum, row) => sum + Number(row['of them, ready today']), 0), own!.l[0]!.ready)
})
