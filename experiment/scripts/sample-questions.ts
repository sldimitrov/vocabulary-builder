/** Prints sample questions, to judge data quality by eye after changing the importer. */
import { join } from 'node:path';
import { Db } from '../server/db.ts';
import { Lexicon } from '../server/lexicon.ts';
import { QuestionBuilder, type Question } from '../server/questions.ts';

const db = new Db(':memory:', join(import.meta.dirname, '..', 'data', 'lexicon.db'));
const lexicon = new Lexicon(db);
const show = (q: Question | null) => (q ? `  [${q.kind}] ${q.prompt} (${q.hint ?? ''}) => ${q.answer} | ${q.options.join(' / ')}` : '  -');

const beautiful = lexicon.word('en:beautiful:a')!;
const builder = new QuestionBuilder(lexicon, 'es');
console.log('beautiful:', builder.synonyms(beautiful).map((w) => w.lemma).join(', '));
for (const kind of ['meaning', 'word', 'synonym', 'antonym', 'gap', 'translation', 'spelling'] as const) console.log(show(builder.build(beautiful, kind)));

for (const [lang, native] of [['en', 'bg'], ['es', 'en'], ['bg', 'en'], ['fr', null]] as const) {
  const start = performance.now();
  const build = new QuestionBuilder(lexicon, native);
  const words = lexicon.randomWords(lang, 2, 4, 60);
  const synonyms = words.map((w) => build.build(w, 'synonym')).filter((q) => q !== null);
  console.log(`\n${lang}: ${synonyms.length}/60 words have a synonym question, ${Math.round(performance.now() - start)}ms`);
  console.log(synonyms.slice(0, 9).map(show).join('\n'));
  console.log(words.slice(0, 5).flatMap((w) => build.mixed(w, 1)).map(show).join('\n'));
  console.log('  pairs:', build.pairs(words, 6).map((p) => `${p.left}=${p.right}`).join('  '));
}
