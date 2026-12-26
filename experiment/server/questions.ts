import { fold } from './languages.ts';
import { Lexicon, isSpellingVariant, type Word } from './lexicon.ts';

export type QuestionKind = 'meaning' | 'word' | 'synonym' | 'antonym' | 'gap' | 'translation' | 'spelling';
export type Question = {
  kind: QuestionKind;
  wordId: string;
  pos: Word['pos'];
  prompt: string;
  hint: string | null;
  /** Empty for spelling questions, which are typed. */
  options: string[];
  answer: string;
  /** Shown after answering. */
  reveal: { lemma: string; gloss: string };
};
export type Pair = { wordId: string; left: string; right: string };

export function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Blanks out the word, and longer forms of it, so a definition can't give the answer away. */
export function mask(text: string, lemma: string): string {
  const stem = lemma.length > 4 ? lemma.replace(/[ey]$/, '') : lemma;
  const tail = lemma.length > 4 ? '\\p{L}*' : '';
  return text.replace(new RegExp(`(?<!\\p{L})${escape(stem)}${tail}(?!\\p{L})`, 'giu'), '____');
}

/** One builder per request: it caches the random words used as wrong options. */
export class QuestionBuilder {
  readonly #lex: Lexicon;
  readonly #native: string | null;
  #pools = new Map<string, Word[]>();

  constructor(lexicon: Lexicon, nativeLang: string | null) {
    this.#lex = lexicon;
    this.#native = nativeLang;
  }

  /**
   * Good synonyms of the word's main meaning, common ones first. The meaning has to matter to the
   * synonym too: WordNet lists "sky" for "toss" (to sky a ball), which would only confuse.
   */
  synonyms(word: Word): Word[] {
    const same = this.#lex.wordsFor(word.main_synset, word.lang, 1);
    const near = word.pos === 'a' ? this.#lex.similar(word, word.main_synset, 0) : [];
    return [...same, ...near].filter((w) => w.id !== word.id && w.teachable && !isSpellingVariant(w.lemma, word.lemma));
  }

  /**
   * Every spelling that could be defended as related to this one. Covers all parts of speech, because
   * players see only "face", not whether we meant the noun or the verb.
   */
  related(word: Word): Set<string> {
    // CROSS JOIN pins SQLite's join order; left to choose, it scans whole tables.
    const rows = this.#lex.db.all<{ lemma: string }>(
      `WITH own AS (SELECT s.synset_id AS id FROM lex.words w CROSS JOIN lex.senses s ON s.word_id = w.id
                    WHERE w.lang = ? AND w.folded = ?),
            near AS (SELECT id FROM own UNION SELECT r.to_id FROM own CROSS JOIN lex.relations r ON r.from_id = own.id),
            far AS (SELECT id FROM near UNION SELECT r.to_id FROM near CROSS JOIN lex.relations r ON r.from_id = near.id AND r.type = 'similar')
       SELECT DISTINCT w.lemma FROM far CROSS JOIN lex.senses s ON s.synset_id = far.id CROSS JOIN lex.words w ON w.id = s.word_id
       WHERE w.lang = ?`,
      word.lang, fold(word.lemma), word.lang,
    );
    return new Set(rows.map((r) => r.lemma));
  }

  #distractors(word: Word, avoid: Word[]): Word[] {
    const level = word.level ?? 6;
    const key = `${word.lang}${word.pos}${level}`;
    let pool = this.#pools.get(key);
    if (!pool) {
      pool = this.#lex.randomWords(word.lang, Math.max(1, level - 1), Math.min(6, level + 1), 80, word.pos);
      this.#pools.set(key, pool);
    }
    const related = this.related(word);
    const taken = [word, ...avoid];
    const out: Word[] = [];
    for (const w of shuffle(pool)) {
      if (related.has(w.lemma) || [...taken, ...out].some((t) => t.main_synset === w.main_synset || isSpellingVariant(t.lemma, w.lemma))) continue;
      out.push(w);
      if (out.length === 3) break;
    }
    return out;
  }

  build(word: Word, kind: QuestionKind): Question | null {
    const { gloss, examples } = this.#lex.synset(word.main_synset);
    const base = { kind, wordId: word.id, pos: word.pos, reveal: { lemma: word.lemma, gloss } };
    const masked = mask(gloss, word.lemma);
    const choice = (prompt: string, hint: string | null, answer: string, wrong: string[]): Question | null =>
      wrong.length === 3 && !wrong.includes(answer)
        ? { ...base, prompt, hint, answer, options: shuffle([answer, ...wrong]) }
        : null;
    const lemmas = (words: Word[]) => words.map((w) => w.lemma);

    switch (kind) {
      case 'meaning':
        return choice(word.lemma, null, masked, this.#distractors(word, []).map((w) => mask(this.#lex.synset(w.main_synset).gloss, w.lemma)));
      case 'word':
        return choice(masked, null, word.lemma, lemmas(this.#distractors(word, [])));
      case 'synonym': {
        const synonym = shuffle(this.synonyms(word).slice(0, 4))[0];
        return synonym ? choice(word.lemma, null, synonym.lemma, lemmas(this.#distractors(word, [synonym]))) : null;
      }
      case 'antonym': {
        const opposite = this.#lex.antonyms(word, word.main_synset).find((w) => w.rank);
        return opposite ? choice(word.lemma, null, opposite.lemma, lemmas(this.#distractors(word, [opposite]))) : null;
      }
      case 'gap': {
        if (word.lang !== 'en') return null;
        const whole = new RegExp(`(?<!\\p{L})${escape(word.lemma)}(?!\\p{L})`, 'iu');
        const example = examples.find((e) => whole.test(e) && e.length > word.lemma.length + 6);
        // The definition goes with it: several words can fit a short sentence.
        return example ? choice(example.replace(whole, '____'), masked, word.lemma, lemmas(this.#distractors(word, []))) : null;
      }
      case 'translation': {
        if (!this.#native || this.#native === word.lang) return null;
        const own = this.#lex.wordsFor(word.main_synset, this.#native, 2).find((w) => w.rank);
        if (!own || isSpellingVariant(own.lemma, word.lemma)) return null; // "virus" in both languages
        const accepted = this.related(own);
        const wrong = this.#distractors(own, []).filter((w) => !accepted.has(w.lemma));
        return choice(word.lemma, null, own.lemma, lemmas(wrong));
      }
      case 'spelling': {
        const own = this.#native && this.#native !== word.lang ? this.#lex.wordsFor(word.main_synset, this.#native, 2)[0] : undefined;
        return { ...base, prompt: masked, hint: own && !isSpellingVariant(own.lemma, word.lemma) ? own.lemma : null, answer: word.lemma, options: [] };
      }
    }
  }

  /** The first `count` kinds, in random order, that the data can support for this word. */
  mixed(word: Word, count: number, kinds: QuestionKind[] = ['meaning', 'word', 'synonym', 'antonym', 'gap', 'translation', 'spelling']): Question[] {
    const out: Question[] = [];
    for (const kind of shuffle(kinds)) {
      if (out.length === count) break;
      const question = this.build(word, kind);
      if (question) out.push(question);
    }
    return out;
  }

  /** Synonym pairs where no word also fits another pair. */
  pairs(candidates: Word[], count: number): Pair[] {
    const pairs: Pair[] = [];
    const used: { left: Word; right: Word; related: Set<string> }[] = [];
    for (const left of candidates) {
      if (pairs.length === count) break;
      const right = this.synonyms(left)[0];
      if (!right) continue;
      const related = new Set([...this.related(left), ...this.related(right)]);
      const clash = used.some(
        (u) =>
          related.has(u.left.lemma) || related.has(u.right.lemma) || u.related.has(left.lemma) || u.related.has(right.lemma) ||
          [u.left.lemma, u.right.lemma].some((l) => l === left.lemma || l === right.lemma),
      );
      if (clash) continue;
      used.push({ left, right, related });
      pairs.push({ wordId: left.id, left: left.lemma, right: right.lemma });
    }
    return pairs;
  }
}
