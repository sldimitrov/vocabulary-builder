/** Checks on the real imported data. Skipped until `npm run import` has been run. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Db } from '../server/db.ts';
import { LANGUAGES, type Lang } from '../server/languages.ts';
import { Lexicon } from '../server/lexicon.ts';
import { QuestionBuilder } from '../server/questions.ts';

const path = join(import.meta.dirname, '..', 'data', 'lexicon.db');
const skip = existsSync(path) ? false : 'run "npm run import" first';

test('imported word data', { skip }, async (t) => {
  const db = new Db(':memory:', path);
  t.after(() => db.close());
  const lexicon = new Lexicon(db);

  await t.test('beautiful leads to gorgeous', () => {
    const synonyms = new QuestionBuilder(lexicon, null).synonyms(lexicon.word('en:beautiful:a')!).map((w) => w.lemma);
    assert.ok(synonyms.includes('gorgeous'));
  });
  await t.test('a word is related to every meaning of its spelling', () => {
    const related = new QuestionBuilder(lexicon, null).related(lexicon.word('en:face:v')!);
    for (const lemma of ['confront', 'look', 'expression']) assert.ok(related.has(lemma), lemma);
  });
  await t.test('a translation spelled the same is not given as a spelling clue', () => {
    const build = new QuestionBuilder(lexicon, 'es');
    assert.equal(build.build(lexicon.word('en:color:n')!, 'spelling')!.hint, null);
    assert.ok(build.build(lexicon.word('en:tree:n')!, 'spelling')!.hint);
  });
  await t.test('verb forms are not taught as obscure nouns', () => {
    const teachable = (id: string) => db.get<{ teachable: number }>('SELECT teachable FROM lex.words WHERE id = ?', id)?.teachable;
    assert.equal(teachable('en:laying:n'), 0);
    assert.equal(teachable('en:building:n'), 1);
    assert.equal(teachable('en:interesting:a'), 1);
  });
  await t.test('words with an offensive main meaning are never taught', () => {
    const row = db.get<{ n: number }>(
      'SELECT count(*) AS n FROM lex.words w JOIN lex.synsets s ON s.id = w.main_synset WHERE w.teachable = 1 AND s.sensitive = 1',
    );
    assert.equal(row!.n, 0);
  });
  for (const lang of Object.keys(LANGUAGES) as Lang[]) {
    await t.test(`${lang}: every level can fill a lesson, a sprint and a match`, () => {
      for (let level = 1; level <= 6; level++) {
        const build = new QuestionBuilder(lexicon, lang === 'en' ? 'bg' : 'en');
        assert.ok(lexicon.randomWords(lang, level, level, 100).length >= 100, `level ${level} words`);
        const words = lexicon.randomWords(lang, Math.max(1, level - 1), Math.min(6, level + 1), 160);
        const questions = words.map((w) => build.build(w, 'synonym')).filter((q) => q !== null);
        assert.ok(questions.length >= 35, `level ${level}: ${questions.length} synonym questions`);
        assert.ok(questions.every((q) => new Set(q.options).size === 4), `level ${level}: repeated options`);
        assert.equal(build.pairs(words.slice(0, 80), 6).length, 6, `level ${level} pairs`);
      }
    });
  }
});
