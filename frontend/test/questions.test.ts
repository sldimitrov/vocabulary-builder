// The rules of practice and games that need no database.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildCustomQuestion, buildPairs, buildQuestion, isSpellingVariant, mask, poolFor, type Facts, type Supplies } from '../../supabase/functions/practice/questions.ts'
import { isRight, matchScore, multiplier, sprintScore } from '../../supabase/functions/practice/rules.ts'
import { KNOWN_AFTER_DAYS, knownSchedule, newSchedule, review } from '../../supabase/functions/practice/schedule.ts'

const other = (lemma: string, mainSynset = lemma) => ({ wordId: `en:${lemma}:a`, lemma, mainSynset })
const beautiful: Facts = {
  wordId: 'en:beautiful:a', synsetId: 'beauty', lemma: 'beautiful', pos: 'a', level: 1,
  gloss: 'delighting the senses, as beautifully made things do', examples: ['a beautiful painting on the wall'],
  synonyms: [other('pretty', 'beauty'), other('gorgeous')], opposites: [other('ugly')],
}
const pool = ['pretty', 'gorgeous', 'ugly', 'lovely', 'quick', 'heavy', 'sour', 'late', 'beautifull'].map((lemma) => ({
  wordId: `en:${lemma}:a`, synsetId: lemma, lemma, gloss: `the meaning of ${lemma}`,
}))
const related = new Map([['beautiful', new Set(['beautiful', 'pretty', 'gorgeous', 'ugly', 'lovely'])]])
const supplies: Supplies = { pools: new Map([[poolFor(beautiful).key, pool]]), related, own: [] }

test('a wrong option is never defensible', () => {
  for (let i = 0; i < 100; i++) {
    const question = buildQuestion(beautiful, 'synonym', supplies)!
    assert.equal(new Set(question.options).size, 4)
    assert.deepEqual(question.options.filter((o) => related.get('beautiful')!.has(o)), [question.answer])
    assert.ok(!question.options.includes('beautifull'))
  }
})

test('without knowing what is related, only typed questions are asked', () => {
  const blind = { ...supplies, related: new Map() }
  assert.equal(buildQuestion(beautiful, 'word', blind), null)
  assert.equal(buildQuestion(beautiful, 'spelling', blind)!.answer, 'beautiful')
})

test('each kind of question has the expected prompt and answer', () => {
  assert.equal(buildQuestion(beautiful, 'antonym', supplies)!.answer, 'ugly')
  assert.equal(buildQuestion(beautiful, 'gap', supplies)!.prompt, 'a ____ painting on the wall')
  assert.equal(buildQuestion(beautiful, 'word', supplies)!.prompt, 'delighting the senses, as ____ made things do')
  assert.equal(buildQuestion({ ...beautiful, opposites: [] }, 'antonym', supplies), null)
  assert.equal(mask('a cat in a category', 'cat'), 'a ____ in a category')
})

test('a teacher’s own words are typed, and the example becomes a gap', () => {
  const cake = { customWordId: 'c1', term: 'piece of cake', explanation: 'something very easy', example: 'The test was a piece of cake.' }
  const gap = buildCustomQuestion(cake, 'gap', supplies)!
  assert.deepEqual([gap.prompt, gap.hint, gap.options], ['The test was a ____.', 'something very easy', []])
  assert.equal(buildCustomQuestion({ ...cake, example: null }, 'gap', supplies), null)
  assert.ok(isRight(gap, '  Piece  of CAKE '))
  assert.ok(!isRight(gap, 'cake'))
})

test('typing forgives accents and curly apostrophes; tapping has to match exactly', () => {
  const typed = { ...buildQuestion(beautiful, 'spelling', supplies)!, answer: "don't touché" }
  assert.ok(isRight(typed, 'Don’t touche'))
  const tapped = buildQuestion(beautiful, 'synonym', supplies)!
  assert.ok(isRight(tapped, tapped.answer))
  assert.ok(!isRight(tapped, tapped.answer.toUpperCase()))
})

test('match pairs never fit each other', () => {
  const word = (lemma: string, synonym: string): Facts => ({ ...beautiful, wordId: lemma, lemma, synonyms: [other(synonym)] })
  const words = [word('big', 'large'), word('huge', 'enormous'), word('fast', 'quick')]
  const near = new Map(Object.entries({
    big: new Set(['huge']), large: new Set(['big']), huge: new Set(['big']), enormous: new Set<string>(), fast: new Set<string>(), quick: new Set<string>(),
  }))
  assert.deepEqual(buildPairs(words, near, 6).map((p) => [p.prompt, p.answer]), [['big', 'large'], ['fast', 'quick']])
})

test('spelling variants are not offered as synonyms', () => {
  for (const [a, b] of [['grey', 'gray'], ['organise', 'organize'], ['good-looking', 'good looking']] as const) assert.ok(isSpellingVariant(a, b), `${a}/${b}`)
  for (const [a, b] of [['beautiful', 'gorgeous'], ['big', 'large'], ['fast', 'quick'], ['ill', 'sick']] as const) assert.ok(!isSpellingVariant(a, b), `${a}/${b}`)
})

test('five right in a row raise the multiplier, and a miss resets it', () => {
  assert.deepEqual([0, 4, 5, 14, 15, 99].map(multiplier), [1, 1, 2, 3, 4, 4])
  assert.equal(sprintScore(Array(6).fill(true)), 70)
  assert.equal(sprintScore([...Array(5).fill(true), false, true]), 60)
  assert.equal(matchScore(20, 1), 225)
  assert.equal(matchScore(500, 9), 10)
})

test('a word answered right each time it is due becomes known', () => {
  let card = newSchedule(0)
  const gaps: number[] = []
  while (card.status === 'learning') {
    card = review(card, true, Date.parse(card.due_at))
    gaps.push(card.interval_days)
    assert.ok(gaps.length < 10, 'never became known')
  }
  assert.deepEqual(gaps.slice(0, 2), [1, 3])
  assert.ok(gaps.at(-1)! >= KNOWN_AFTER_DAYS)
})

test('practising early changes nothing, and a miss brings a known word back in ten minutes', () => {
  const card = review(newSchedule(0), true, 0)
  assert.deepEqual(review(card, true, 1000), card)
  const missed = review(knownSchedule(0), false, 5000)
  assert.deepEqual([missed.status, missed.lapses, Date.parse(missed.due_at)], ['learning', 1, 5000 + 600_000])
  let hard = newSchedule(0)
  for (let i = 0; i < 30; i++) hard = review(hard, false, i)
  assert.equal(hard.ease, 1.3)
})
