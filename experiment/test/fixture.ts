import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Db } from '../server/db.ts';
import { fold } from '../server/languages.ts';

/** A tiny word database: beautiful/pretty/gorgeous/ugly, plus unrelated filler to build wrong options from. */
export function openFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'vocab-'));
  const path = join(dir, 'lexicon.db');
  const lex = new DatabaseSync(path);
  lex.exec(`
    CREATE TABLE synsets (id TEXT PRIMARY KEY, pos TEXT, gloss TEXT, examples TEXT, sensitive INTEGER);
    CREATE TABLE words (id TEXT PRIMARY KEY, lang TEXT, lemma TEXT, folded TEXT, pos TEXT, rank INTEGER, level INTEGER, teachable INTEGER, main_synset TEXT);
    CREATE TABLE senses (word_id TEXT, synset_id TEXT, ord INTEGER, PRIMARY KEY (word_id, ord));
    CREATE TABLE relations (from_id TEXT, to_id TEXT, type TEXT, from_lemma TEXT, to_lemma TEXT);
    BEGIN;
  `);
  const synset = (id: string, gloss: string, examples: string[] = []) =>
    lex.prepare('INSERT INTO synsets VALUES (?, ?, ?, ?, 0)').run(id, 'a', gloss, JSON.stringify(examples));
  const word = (lang: string, lemma: string, level: number, ...synsets: string[]) => {
    const id = `${lang}:${lemma}:a`;
    lex.prepare('INSERT INTO words VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)').run(id, lang, lemma, fold(lemma), 'a', level * 900, level, synsets[0]!);
    synsets.forEach((s, i) => lex.prepare('INSERT INTO senses VALUES (?, ?, ?)').run(id, s, i));
  };
  synset('beauty', 'delighting the senses', ['a beautiful painting on the wall']);
  synset('dazzle', 'dazzlingly beautiful');
  synset('ugly', 'displeasing to the senses');
  word('en', 'beautiful', 1, 'beauty');
  word('en', 'pretty', 1, 'beauty');
  word('en', 'gorgeous', 2, 'dazzle');
  word('en', 'ugly', 1, 'ugly');
  word('es', 'hermoso', 1, 'beauty');
  word('es', 'bello', 1, 'beauty');
  word('es', 'único', 1, 'ugly');
  const relate = lex.prepare('INSERT INTO relations VALUES (?, ?, ?, ?, ?)');
  relate.run('beauty', 'dazzle', 'similar', null, null);
  relate.run('dazzle', 'beauty', 'similar', null, null);
  relate.run('beauty', 'ugly', 'antonym', 'beautiful', 'ugly');
  // 60 made-up meanings with two unrelated-looking words each, ten meanings per level.
  const consonants = 'bdfgklmnpt';
  for (let i = 0; i < 60; i++) {
    const [a, b, v] = [consonants[i % 10]!, consonants[Math.floor(i / 10)]!, 'aeiou'[i % 5]!];
    synset(`x${i}`, `filler meaning ${i}`);
    word('en', `${a}${v}${b}zo`, (i % 6) + 1, `x${i}`);
    word('en', `u${b}r${v}${a}`, (i % 6) + 1, `x${i}`);
  }
  lex.exec('COMMIT');
  lex.close();
  const db = new Db(':memory:', path);
  return {
    db,
    close() {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
