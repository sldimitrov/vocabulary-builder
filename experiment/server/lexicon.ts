import type { Db } from './db.ts';
import { fold, type Lang } from './languages.ts';

export type Word = {
  id: string; lang: Lang; lemma: string; pos: 'n' | 'v' | 'a' | 'r';
  rank: number | null; level: number | null; main_synset: string; teachable: 0 | 1;
};
export type WordLink = { id: string; lemma: string };
export type Sense = {
  gloss: string; examples: string[];
  synonyms: WordLink[]; similar: WordLink[]; antonyms: WordLink[]; translations: WordLink[];
};
export type WordDetail = Word & { senses: Sense[]; moreSenses: number };

const COLUMNS = 'w.id, w.lang, w.lemma, w.pos, w.rank, w.level, w.main_synset, w.teachable';
const MAX_SENSES = 6;

/** "grey" / "gray", "colours" / "colour" or a shared root: technically synonyms, useless as a question. */
export function isSpellingVariant(a: string, b: string): boolean {
  const [x, y] = [fold(a), fold(b)];
  if (x === y || x.replaceAll(/[ -]/g, '') === y.replaceAll(/[ -]/g, '')) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (long.startsWith(short) && long.length - short.length <= 2) return true;
  let shared = 0;
  while (shared < short.length && short[shared] === long[shared]) shared++;
  if (shared >= 4 && shared / long.length >= 0.6) return true;
  if (short.length < 4 || long.length - short.length > 1) return false;
  return short.slice(shared + 1) === long.slice(shared + 1) || short.slice(shared) === long.slice(shared + 1);
}

export class Lexicon {
  readonly db: Db;
  constructor(db: Db) {
    this.db = db;
  }

  word(id: string): Word | undefined {
    return this.db.get<Word>(`SELECT ${COLUMNS} FROM lex.words w WHERE w.id = ?`, id);
  }

  synset(id: string): { gloss: string; examples: string[] } {
    const row = this.db.get<{ gloss: string; examples: string }>('SELECT gloss, examples FROM lex.synsets WHERE id = ?', id)!;
    return { gloss: row.gloss, examples: JSON.parse(row.examples) };
  }

  /** Words of `lang` carrying a meaning, most useful first. `maxOrd` drops words for which it is a rare meaning. */
  wordsFor(synsetId: string, lang: string, maxOrd = 99): Word[] {
    return this.db.all<Word>(
      `SELECT ${COLUMNS} FROM lex.senses s JOIN lex.words w ON w.id = s.word_id
       WHERE s.synset_id = ? AND w.lang = ? AND s.ord <= ?
       ORDER BY w.rank IS NULL, w.rank`,
      synsetId, lang, maxOrd,
    );
  }

  similarSynsets(synsetId: string): string[] {
    return this.db
      .all<{ to_id: string }>(
        `SELECT r.to_id FROM lex.relations r JOIN lex.synsets s ON s.id = r.to_id
         WHERE r.from_id = ? AND r.type = 'similar' AND s.sensitive = 0`,
        synsetId,
      )
      .map((r) => r.to_id);
  }

  similar(word: Word, synsetId: string, maxOrd = 99): Word[] {
    const own = new Set(this.wordsFor(synsetId, word.lang).map((w) => w.id));
    return unique(this.similarSynsets(synsetId).flatMap((id) => this.wordsFor(id, word.lang, maxOrd)))
      .filter((w) => !own.has(w.id))
      .sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
  }

  antonyms(word: Word, synsetId: string): Word[] {
    const links = this.db.all<{ to_id: string; from_lemma: string | null; to_lemma: string | null }>(
      `SELECT to_id, from_lemma, to_lemma FROM lex.relations WHERE from_id = ? AND type = 'antonym'`,
      synsetId,
    );
    return unique(
      links.flatMap((link) => {
        // Opposites are recorded between English words; other languages borrow the meaning pair.
        if (word.lang === 'en' && link.from_lemma && link.from_lemma !== word.lemma) return [];
        const words = this.wordsFor(link.to_id, word.lang);
        return word.lang === 'en' && link.to_lemma ? words.filter((w) => w.lemma === link.to_lemma) : words;
      }),
    );
  }

  detail(id: string, nativeLang: string | null): WordDetail | undefined {
    const word = this.word(id);
    if (!word) return undefined;
    const synsets = this.db.all<{ synset_id: string }>('SELECT synset_id FROM lex.senses WHERE word_id = ? ORDER BY ord', id);
    const link = (words: Word[], max: number) =>
      words.filter((w) => w.id !== id).slice(0, max).map((w) => ({ id: w.id, lemma: w.lemma }));
    return {
      ...word,
      moreSenses: Math.max(0, synsets.length - MAX_SENSES),
      senses: synsets.slice(0, MAX_SENSES).map(({ synset_id }) => ({
        ...this.synset(synset_id),
        ...(word.lang === 'en' ? {} : { examples: [] }), // WordNet's examples are English sentences
        synonyms: link(this.wordsFor(synset_id, word.lang), 8),
        similar: link(this.similar(word, synset_id), 8),
        antonyms: link(this.antonyms(word, synset_id), 4),
        translations: nativeLang && nativeLang !== word.lang ? link(this.wordsFor(synset_id, nativeLang), 4) : [],
      })),
    };
  }

  search(lang: Lang, query: string, limit: number): Word[] {
    const q = fold(query.trim());
    if (!q) return [];
    return this.db.all<Word>(
      `SELECT ${COLUMNS} FROM lex.words w
       WHERE w.lang = ? AND w.folded >= ? AND w.folded < ?
       ORDER BY w.folded <> ?, w.rank IS NULL, w.rank, w.folded LIMIT ?`,
      lang, q, `${q}\u{10FFFF}`, q, limit,
    );
  }

  /** Random teachable words near a level. */
  randomWords(lang: Lang, minLevel: number, maxLevel: number, limit: number, pos?: string): Word[] {
    return this.db.all<Word>(
      `SELECT ${COLUMNS} FROM lex.words w
       WHERE w.id IN (
         SELECT id FROM lex.words
         WHERE teachable = 1 AND lang = ? AND level BETWEEN ? AND ? AND (? IS NULL OR pos = ?)
         ORDER BY random() LIMIT ?
       ) ORDER BY random()`,
      lang, minLevel, maxLevel, pos ?? null, pos ?? null, limit,
    );
  }

  /** The user's own words, those due soonest first. */
  ownWords(userId: number, lang: Lang, limit: number, dueBefore = Number.MAX_SAFE_INTEGER): Word[] {
    return this.db.all<Word>(
      `SELECT ${COLUMNS} FROM cards c JOIN lex.words w ON w.id = c.word_id
       WHERE c.user_id = ? AND c.lang = ? AND c.due_at <= ? ORDER BY c.due_at LIMIT ?`,
      userId, lang, dueBefore, limit,
    );
  }

  /** Teachable words at a level that the user hasn't met, moving up a level once one is used up. */
  newWords(userId: number, lang: Lang, level: number, limit: number): Word[] {
    return this.db.all<Word>(
      `SELECT ${COLUMNS} FROM lex.words w
       WHERE w.id IN (
         SELECT id FROM lex.words t
         WHERE teachable = 1 AND lang = ? AND level >= ?
           AND NOT EXISTS (SELECT 1 FROM cards c WHERE c.user_id = ? AND c.word_id = t.id)
         ORDER BY level, random() LIMIT ?
       ) ORDER BY w.level, random()`,
      lang, level, userId, limit,
    );
  }
}

export function unique<T extends { id: string }>(items: T[]): T[] {
  return [...new Map(items.map((item) => [item.id, item])).values()];
}
