/**
 * Builds data/lexicon.db from open datasets. Downloads are cached in data/raw,
 * and pinned to exact commits so every import gives the same result.
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { LANGUAGES, fold, levelForRank, type Lang } from '../server/languages.ts';

const DATA = join(import.meta.dirname, '..', 'data');
const RAW = join(DATA, 'raw');
const GH = 'https://raw.githubusercontent.com';
const WORDNET = `${GH}/nltk/nltk_data/550b6625bcef1f2abff2ff770a5a0d272c9c6b2a/packages/corpora/wordnet.zip`;
const OMW = `${GH}/omwn/omw-data/406bf83b3c507a3d1f26e88252d5d66893fd36bf/wns`;
const FREQ = `${GH}/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018`;

type Pos = 'n' | 'v' | 'a' | 'r';
type Synset = {
  id: string; pos: Pos; gloss: string; examples: string[]; lemmas: string[];
  instance: boolean; sensitive: boolean; weight: number;
};
type Word = { lemma: string; pos: Pos; senses: { synset: string; weight: number }[] };

async function download(url: string, name: string): Promise<Buffer> {
  const file = join(RAW, name);
  if (!existsSync(file)) {
    console.log(`  downloading ${name}`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
    writeFileSync(`${file}.part`, Buffer.from(await res.arrayBuffer()));
    renameSync(`${file}.part`, file);
  }
  return readFileSync(file);
}

/** Reads a zip into memory; entry names are only used as lookup keys, never as paths. */
function unzip(zip: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error('Not a zip file');
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLen = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLen);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const body = zip.subarray(start, start + size);
    files.set(name, (method === 8 ? inflateRawSync(body) : body).toString('utf8'));
    at += 46 + nameLen + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}

// Meanings we keep in the dictionary but never teach or use as quiz options.
const SENSITIVE_GLOSS =
  /\b(offensive|derogatory|disparag\w+|obscene|obscenity|vulgar|slur|ethnic|sexual\w*|copulat\w+|prostitut\w+|genital\w*|masturbat\w+|orgasm|penis|vagina|vulva|anus|breasts?|nipple|feces|excrement|defecat\w+|rape)\b/i;
const SENSITIVE_WORDS = new Set(
  'bullshit fuck fucking fucked shit shitty bitch bastard ass arse asshole cock dick pussy cunt tit tits whore slut prick piss crap nigger fag faggot dyke screw bang balls bugger wank turd hooker negro nazi'.split(' '),
);

// Common in subtitles for another reason (names, "haven't"), or listed with a dated meaning first.
const MISLEADING_WORDS = new Set(
  'gay queer haven despite harry jimmy billy bobby molly sally carol donna victor teddy sandy batman chuck'.split(' '),
);

const posOf = (p: string): Pos => (p === 's' ? 'a' : p) as Pos;
const clean = (lemma: string) => lemma.replace(/\((a|p|ip)\)$/, '').replaceAll('_', ' ').trim();

function readWordnet(files: Map<string, string>) {
  const synsets = new Map<string, Synset>();
  const relations: [string, string, string, string | null, string | null][] = [];
  const raw = (name: string) => {
    const text = files.get(`wordnet/${name}`);
    if (!text) throw new Error(`wordnet.zip is missing ${name}`);
    return text.split('\n');
  };
  const antonyms: { from: string; to: string; a: number; b: number }[] = [];

  for (const file of ['noun', 'verb', 'adj', 'adv']) {
    for (const line of raw(`data.${file}`)) {
      if (!/^\d{8} /.test(line)) continue;
      const bar = line.indexOf('|');
      const f = line.slice(0, bar).trim().split(' ');
      const pos = posOf(f[2]!);
      const id = `${f[0]}-${pos}`;
      const count = parseInt(f[3]!, 16);
      const lemmas = Array.from({ length: count }, (_, i) => clean(f[4 + i * 2]!));
      const text = line.slice(bar + 1).trim();
      const quote = text.indexOf('"');
      const gloss = (quote < 0 ? text : text.slice(0, quote)).replace(/[;:,\s]+$/, '');
      const examples = [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]!.trim());
      let instance = false;
      let p = 4 + count * 2;
      for (let n = Number(f[p++]); n > 0; n--, p += 4) {
        const [symbol, offset, targetPos, words] = f.slice(p, p + 4) as [string, string, string, string];
        const to = `${offset}-${posOf(targetPos)}`;
        if (symbol === '@i') instance = true;
        else if (symbol === '&') relations.push([id, to, 'similar', null, null]);
        else if (symbol === '!')
          antonyms.push({ from: id, to, a: parseInt(words.slice(0, 2), 16), b: parseInt(words.slice(2), 16) });
      }
      const sensitive = SENSITIVE_GLOSS.test(gloss) || lemmas.some((l) => SENSITIVE_WORDS.has(l.toLowerCase()));
      if (gloss) synsets.set(id, { id, pos, gloss, examples, lemmas, instance, sensitive, weight: 0 });
    }
  }
  for (const { from, to, a, b } of antonyms) {
    relations.push([from, to, 'antonym', synsets.get(from)?.lemmas[a - 1] ?? null, synsets.get(to)?.lemmas[b - 1] ?? null]);
  }

  // index.sense orders each word's meanings and says how often each was seen in tagged text.
  const order = new Map<string, { n: number; count: number }>();
  for (const line of raw('index.sense')) {
    const [key, offset, n, count] = line.trim().split(' ');
    if (!key || !offset) continue;
    const [lemma, rest] = key.split('%') as [string, string];
    const pos = posOf(' nvars'[Number(rest[0])]!);
    order.set(`${clean(lemma)}|${offset}-${pos}`, { n: Number(n), count: Number(count) });
    const synset = synsets.get(`${offset}-${pos}`);
    if (synset) synset.weight += Number(count);
  }
  const words = new Map<string, Word>();
  for (const s of synsets.values()) {
    for (const lemma of s.lemmas) {
      const o = order.get(`${lemma.toLowerCase()}|${s.id}`);
      const word = words.get(`${lemma}|${s.pos}`) ?? { lemma, pos: s.pos, senses: [] };
      word.senses.push({ synset: s.id, weight: (o?.count ?? 0) - (o?.n ?? 99) / 1000 });
      words.set(`${lemma}|${s.pos}`, word);
    }
  }
  const irregular = new Map<string, string[]>();
  for (const file of ['noun', 'verb', 'adj', 'adv']) {
    for (const line of raw(`${file}.exc`)) {
      const [form, ...bases] = line.trim().split(' ');
      if (form && bases.length) irregular.set(form, [...(irregular.get(form) ?? []), ...bases]);
    }
  }
  return { synsets, relations, words, irregular };
}

/**
 * Base words an English form could come from. "laying" is listed as a noun (egg-laying), but it is
 * common in subtitles because of "lay", so its frequency says nothing about the noun.
 */
function baseForms(lemma: string, pos: Pos, irregular: Map<string, string[]>): string[] {
  const endings: [RegExp, string][] = [[/ies$/, 'y'], [/es$/, ''], [/s$/, ''], [/ied$/, 'y'], [/(ed|ing)$/, '']];
  if (pos === 'a' || pos === 'r') endings.push([/i(er|est)$/, 'y'], [/(er|est)$/, '']);
  const stems = endings.filter(([end]) => end.test(lemma)).map(([end, to]) => lemma.replace(end, to));
  const bases = stems.flatMap((s) => [s, `${s}e`, s.replace(/(.)\1$/, '$1')]);
  return [...(irregular.get(lemma) ?? []), ...bases].filter((b) => b.length > 1 && b !== lemma);
}

function readOmw(text: string, synsets: Map<string, Synset>): Map<string, Word> {
  const words = new Map<string, Word>();
  for (const line of text.split('\n')) {
    const [rawId, type, value] = line.trimEnd().split('\t');
    if (!type || !/(^|:)lemma$/.test(type) || !value) continue; // "lemma" or "spa:lemma"
    const pos = posOf(rawId!.slice(-1));
    const synset = synsets.get(`${rawId!.slice(0, 8)}-${pos}`);
    const lemma = clean(value.normalize('NFC'));
    if (!synset || !lemma) continue;
    const word = words.get(`${lemma}|${pos}`) ?? { lemma, pos, senses: [] };
    if (!word.senses.some((s) => s.synset === synset.id)) word.senses.push({ synset: synset.id, weight: synset.weight });
    words.set(`${lemma}|${pos}`, word);
  }
  return words;
}

function readRanks(text: string): Map<string, number> {
  const ranks = new Map<string, number>();
  text.split('\n').forEach((line, i) => {
    const word = line.split(' ')[0]?.normalize('NFC');
    if (word && !ranks.has(word)) ranks.set(word, i + 1);
  });
  return ranks;
}

/**
 * A very common word with no sightings in WordNet's tagged texts is usually common for another reason:
 * grammar ("at", "will"), a name ("Jimmy", also a crowbar) or a form of another word.
 */
const COMMON_RANK = 4000;
const GRAMMAR_RANK = 60;

function isTeachable(word: Word, rank: number | undefined, lang: Lang, synsets: Map<string, Synset>, best: number, suspicious: boolean) {
  if (!rank || rank <= GRAMMAR_RANK) return false;
  if (!/^\p{Ll}{3,}$/u.test(word.lemma)) return false;
  const main = synsets.get(word.senses[0]!.synset)!;
  if (main.instance || main.sensitive || (lang === 'en' && (SENSITIVE_WORDS.has(word.lemma) || MISLEADING_WORDS.has(word.lemma)))) return false;
  const seen = word.senses.reduce((sum, s) => sum + Math.max(0, s.weight), 0);
  if (rank <= COMMON_RANK && seen < 1 && (lang !== 'en' || word.lemma.length <= 4 || suspicious)) return false;
  return seen >= best * 0.25; // skip a word's rare part of speech, such as "like" as a noun
}

const started = Date.now();
mkdirSync(RAW, { recursive: true });
console.log('Reading English WordNet');
const { synsets, relations, words: english, irregular } = readWordnet(unzip(await download(WORDNET, 'wordnet.zip')));

const target = join(DATA, 'lexicon.db');
const temp = `${target}.new`;
rmSync(temp, { force: true });
const db = new DatabaseSync(temp);
db.exec(`
  PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
  CREATE TABLE synsets (id TEXT PRIMARY KEY, pos TEXT NOT NULL, gloss TEXT NOT NULL, examples TEXT NOT NULL, sensitive INTEGER NOT NULL) WITHOUT ROWID;
  CREATE TABLE words (
    id TEXT PRIMARY KEY, lang TEXT NOT NULL, lemma TEXT NOT NULL, folded TEXT NOT NULL, pos TEXT NOT NULL,
    rank INTEGER, level INTEGER, teachable INTEGER NOT NULL, main_synset TEXT NOT NULL
  ) WITHOUT ROWID;
  CREATE TABLE senses (word_id TEXT NOT NULL, synset_id TEXT NOT NULL, ord INTEGER NOT NULL, PRIMARY KEY (word_id, ord)) WITHOUT ROWID;
  CREATE TABLE relations (from_id TEXT NOT NULL, to_id TEXT NOT NULL, type TEXT NOT NULL, from_lemma TEXT, to_lemma TEXT);
  BEGIN;
`);
const addSynset = db.prepare('INSERT INTO synsets VALUES (?, ?, ?, ?, ?)');
for (const s of synsets.values()) addSynset.run(s.id, s.pos, s.gloss, JSON.stringify(s.examples), Number(s.sensitive));
const addRelation = db.prepare('INSERT INTO relations VALUES (?, ?, ?, ?, ?)');
for (const r of relations) addRelation.run(...r);

const addWord = db.prepare('INSERT INTO words VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
const addSense = db.prepare('INSERT INTO senses VALUES (?, ?, ?)');
for (const lang of Object.keys(LANGUAGES) as Lang[]) {
  const { name, wordnet } = LANGUAGES[lang];
  console.log(name);
  const ranks = readRanks((await download(`${FREQ}/${lang}/${lang}_50k.txt`, `${lang}_50k.txt`)).toString('utf8'));
  const words = wordnet
    ? readOmw((await download(`${OMW}/${wordnet}`, `${lang}.tab`)).toString('utf8'), synsets)
    : english;
  const best = new Map<string, number>();
  for (const w of words.values()) {
    w.senses.sort((a, b) => b.weight - a.weight);
    const seen = w.senses.reduce((sum, s) => sum + Math.max(0, s.weight), 0);
    best.set(w.lemma, Math.max(best.get(w.lemma) ?? 0, seen));
  }
  let teachable = 0;
  for (const w of words.values()) {
    const id = `${lang}:${w.lemma}:${w.pos}`;
    const rank = ranks.get(w.lemma);
    const bases = lang === 'en' ? baseForms(w.lemma, w.pos, irregular).filter((b) => best.has(b)) : [];
    const base = Math.max(0, ...bases.map((b) => best.get(b)!));
    const suspicious = bases.length > 0 || best.has(w.lemma.charAt(0).toUpperCase() + w.lemma.slice(1));
    const seen = w.senses.reduce((sum, s) => sum + Math.max(0, s.weight), 0);
    const teach = isTeachable(w, rank, lang, synsets, best.get(w.lemma)!, suspicious) && seen >= base * 0.1;
    teachable += Number(teach);
    addWord.run(id, lang, w.lemma, fold(w.lemma), w.pos, rank ?? null, rank ? levelForRank(rank) : null, Number(teach), w.senses[0]!.synset);
    w.senses.forEach((s, i) => addSense.run(id, s.synset, i));
  }
  if (!teachable) throw new Error(`No teachable words for ${name}: has the source format changed?`);
  console.log(`  ${words.size} words, ${teachable} teachable`);
}
db.exec(`
  COMMIT;
  CREATE INDEX words_search ON words (lang, folded);
  CREATE INDEX words_teach ON words (lang, level, pos) WHERE teachable = 1;
  CREATE INDEX senses_synset ON senses (synset_id);
  CREATE INDEX relations_from ON relations (from_id, type);
  ANALYZE;
`);
db.close();
rmSync(target, { force: true });
renameSync(temp, target);
console.log(`Built ${target} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
