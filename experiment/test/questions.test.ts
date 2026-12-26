import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Lexicon, isSpellingVariant } from '../server/lexicon.ts';
import { QuestionBuilder, mask } from '../server/questions.ts';
import { openFixture } from './fixture.ts';

const fixture = openFixture();
after(() => fixture.close());
const lexicon = new Lexicon(fixture.db);
const beautiful = lexicon.word('en:beautiful:a')!;
const build = () => new QuestionBuilder(lexicon, 'es');

test('beautiful has both exact and near synonyms', () => {
  assert.deepEqual(build().synonyms(beautiful).map((w) => w.lemma), ['pretty', 'gorgeous']);
});

test('a wrong option is never defensible', () => {
  const related = ['pretty', 'gorgeous', 'ugly', 'beautiful'];
  for (let i = 0; i < 100; i++) {
    const q = build().build(beautiful, 'synonym')!;
    assert.equal(new Set(q.options).size, 4);
    assert.deepEqual(q.options.filter((o) => related.includes(o)), [q.answer]);
  }
});

test('each kind of question has the expected answer', () => {
  assert.equal(build().build(beautiful, 'antonym')!.answer, 'ugly');
  assert.equal(build().build(beautiful, 'spelling')!.answer, 'beautiful');
  const gap = build().build(beautiful, 'gap')!;
  assert.equal(gap.prompt, 'a ____ painting on the wall');
  assert.equal(gap.answer, 'beautiful');
});

test('kinds the data cannot support are skipped', () => {
  assert.equal(build().build(lexicon.word('en:ugly:a')!, 'antonym'), null);
  assert.equal(new QuestionBuilder(lexicon, null).build(beautiful, 'translation'), null);
});

test('definitions do not give the word away', () => {
  assert.equal(mask('dazzlingly beautiful and beautifully made', 'beautiful'), 'dazzlingly ____ and ____ made');
  assert.equal(mask('a cat in a category', 'cat'), 'a ____ in a category');
});

test('match pairs never share a meaning', () => {
  const pairs = build().pairs(lexicon.randomWords('en', 1, 6, 200), 6);
  assert.equal(pairs.length, 6);
  const tiles = pairs.flatMap((p) => [p.left, p.right]);
  assert.equal(new Set(tiles).size, 12);
  assert.ok(tiles.filter((t) => ['beautiful', 'pretty', 'gorgeous'].includes(t)).length <= 2);
});

test('spelling variants are not offered as synonyms', () => {
  for (const [a, b] of [['grey', 'gray'], ['organise', 'organize'], ['good-looking', 'good looking'], ['постъпя', 'постъпвам']] as const) {
    assert.ok(isSpellingVariant(a, b), `${a}/${b}`);
  }
  for (const [a, b] of [['beautiful', 'gorgeous'], ['big', 'large'], ['fast', 'quick'], ['ill', 'sick']] as const) {
    assert.ok(!isSpellingVariant(a, b), `${a}/${b}`);
  }
});

test('opposites work in languages that only borrow the link', () => {
  assert.deepEqual(lexicon.antonyms(lexicon.word('es:bello:a')!, 'beauty').map((w) => w.lemma), ['único']);
});

test('search ignores accents and case', () => {
  assert.deepEqual(lexicon.search('es', 'UNI', 5).map((w) => w.lemma), ['único']);
});
