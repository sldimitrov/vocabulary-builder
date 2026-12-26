/** Turns words into questions. Same rules as experiment/server/questions.ts, but without reading the database. */
import type { Intro, Kind, Question } from './rules.ts'

export type Other = { wordId: string; lemma: string; mainSynset: string }
/** A dictionary word in one meaning, with what we know about it. */
export type Facts = {
  wordId: string
  synsetId: string
  lemma: string
  pos: string
  level: number | null
  gloss: string
  examples: string[]
  synonyms: Other[]
  opposites: Other[]
}
export type CustomFacts = { customWordId: string; term: string; explanation: string; example: string | null }
export type Candidate = { wordId: string; synsetId: string; lemma: string; gloss: string }

/** Words to pick wrong options from, and which words are too close to be wrong. `own` are the teacher's own words. */
export type Supplies = { pools: Map<string, Candidate[]>; related: Map<string, Set<string>>; own: CustomFacts[] }

export function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** "grey" / "gray", "colours" / "colour" or a shared root: technically synonyms, useless as a question. */
export function isSpellingVariant(a: string, b: string): boolean {
  const [x, y] = [fold(a), fold(b)]
  if (x === y || x.replaceAll(/[ -]/g, '') === y.replaceAll(/[ -]/g, '')) return true
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  if (long.startsWith(short) && long.length - short.length <= 2) return true
  let shared = 0
  while (shared < short.length && short[shared] === long[shared]) shared++
  if (shared >= 4 && shared / long.length >= 0.6) return true
  if (short.length < 4 || long.length - short.length > 1) return false
  return short.slice(shared + 1) === long.slice(shared + 1) || short.slice(shared) === long.slice(shared + 1)
}

/** Blanks out the word, and longer forms of it, so a definition can't give the answer away. */
export function mask(text: string, lemma: string): string {
  const stem = lemma.length > 4 ? lemma.replace(/[ey]$/, '') : lemma
  const tail = lemma.length > 4 ? '\\p{L}*' : ''
  return text.replace(new RegExp(`(?<!\\p{L})${escape(stem)}${tail}(?!\\p{L})`, 'giu'), '____')
}

/** The sentence with the word left out, or null when the word isn't in it as such. */
function gapIn(sentence: string, word: string): string | null {
  const whole = new RegExp(`(?<!\\p{L})${escape(word)}(?!\\p{L})`, 'iu')
  return whole.test(sentence) && sentence.length > word.length + 6 ? sentence.replace(whole, '____') : null
}

export const goodSynonyms = (word: Facts) => word.synonyms.filter((s) => !isSpellingVariant(s.lemma, word.lemma))

/** Wrong options have the same part of speech and about the same level. */
export function poolFor(word: Pick<Facts, 'pos' | 'level'>) {
  const level = word.level ?? 6
  return { key: `${word.pos}${level}`, wish: { pos: word.pos, from: Math.max(1, level - 1), to: Math.min(6, level + 1), count: 80 } }
}

function wrongOptions(word: Facts, avoid: Other[], { pools, related }: Supplies): Candidate[] {
  const tooClose = related.get(word.lemma)
  if (!tooClose) return [] // without knowing what's related, no option is safe
  const taken = [{ lemma: word.lemma, synset: word.synsetId }, ...avoid.map((a) => ({ lemma: a.lemma, synset: a.mainSynset }))]
  const out: Candidate[] = []
  for (const other of shuffle(pools.get(poolFor(word).key) ?? [])) {
    if (tooClose.has(other.lemma) || taken.some((t) => t.synset === other.synsetId || isSpellingVariant(t.lemma, other.lemma))) continue
    out.push(other)
    taken.push({ lemma: other.lemma, synset: other.synsetId })
    if (out.length === 3) break
  }
  return out
}

/** Null when the data can't support this kind of question for this word. */
export function buildQuestion(word: Facts, kind: Kind, supplies: Supplies): Question | null {
  const masked = mask(word.gloss, word.lemma)
  const base = {
    word: { wordId: word.wordId, synsetId: word.synsetId, customWordId: null },
    kind, pos: word.pos, reveal: { lemma: word.lemma, gloss: word.gloss },
  }
  const choice = (prompt: string, hint: string | null, answer: string, wrong: string[]): Question | null =>
    wrong.length === 3 && new Set([answer, ...wrong]).size === 4
      ? { ...base, prompt, hint, answer, options: shuffle([answer, ...wrong]) }
      : null
  const words = (avoid: Other[] = []) => wrongOptions(word, avoid, supplies).map((w) => w.lemma)

  switch (kind) {
    case 'meaning':
      return choice(word.lemma, null, masked, wrongOptions(word, [], supplies).map((w) => mask(w.gloss, w.lemma)))
    case 'word':
      return choice(masked, null, word.lemma, words())
    case 'synonym': {
      const synonym = shuffle(goodSynonyms(word).slice(0, 4))[0]
      return synonym ? choice(word.lemma, null, synonym.lemma, words([synonym])) : null
    }
    case 'antonym': {
      const opposite = word.opposites[0]
      return opposite ? choice(word.lemma, null, opposite.lemma, words([opposite])) : null
    }
    case 'gap': {
      const sentence = word.examples.map((e) => gapIn(e, word.lemma)).find((e) => e !== null)
      // The definition goes with it: several words can fit a short sentence.
      return sentence ? choice(sentence, masked, word.lemma, words()) : null
    }
    case 'spelling':
      return { ...base, prompt: masked, hint: null, answer: word.lemma, options: [] }
    case 'match':
      return null // made by buildPairs, because the pairs depend on each other
  }
}

/** Whether a teacher explained a word in another alphabet, such as "маса" for "table". We take that as its translation. */
export const isTranslated = (word: CustomFacts) => /^\P{L}*(?!\p{Script=Latin})\p{L}/u.test(word.explanation)

/** The words in "flat / apartment", any of which is right. Leaves out notes in brackets. */
export const alternatives = (text: string) =>
  text.replace(/\(.*?\)/g, '').split(/\s+\/\s+|[,;]\s+/).map((part) => part.trim().replace(/[.!?]+$/, '').toLowerCase()).filter(Boolean)

/** Three of the teacher's other translated words that can't be right as well: "чаша" is both "glass" and "cup". */
function wrongTranslations(word: CustomFacts, { own, related }: Supplies): CustomFacts[] {
  const out: CustomFacts[] = []
  const tooClose = new Set(alternatives(word.term).flatMap((term) => [...(related.get(term) ?? [])].map((w) => w.toLowerCase())))
  const overlap = (a: string, b: string) => alternatives(a).some((part) => alternatives(b).includes(part))
  for (const other of shuffle(own)) {
    if (!isTranslated(other) || alternatives(other.term).some((term) => tooClose.has(term))) continue
    if ([word, ...out].some((w) => overlap(w.term, other.term) || overlap(w.explanation, other.explanation) || isSpellingVariant(w.term, other.term))) continue
    out.push(other)
    if (out.length === 3) break
  }
  return out
}

/** A teacher's own words are typed: we have no synonyms or safe wrong options for them. Translations can also be chosen. */
export function buildCustomQuestion(word: CustomFacts, kind: 'meaning' | 'word' | 'spelling' | 'gap', supplies: Supplies): Question | null {
  const base = {
    word: { wordId: null, synsetId: null, customWordId: word.customWordId },
    kind, pos: null, hint: null, answer: word.term, options: [], reveal: { lemma: word.term, gloss: word.explanation },
  }
  const masked = mask(word.explanation, word.term)
  const translated = isTranslated(word)
  if (kind === 'meaning' || kind === 'word') {
    const wrong = translated ? wrongTranslations(word, supplies) : []
    if (wrong.length < 3) return null
    return kind === 'meaning'
      ? { ...base, prompt: word.term, answer: word.explanation, options: shuffle([word, ...wrong].map((w) => w.explanation)) }
      : { ...base, prompt: word.explanation, options: shuffle([word, ...wrong].map((w) => w.term)) }
  }
  if (kind === 'spelling') {
    // One of "flat / apartment" is enough. The first letter shows which.
    const answer = translated ? shuffle(word.term.split(/\s+\/\s+/))[0]! : word.term
    return { ...base, prompt: masked, answer }
  }
  const sentence = word.example && gapIn(word.example, word.term)
  return sentence ? { ...base, prompt: sentence, hint: masked } : null
}

/** Up to `count` different questions about a word, in random order. */
export function mixed(word: Facts | CustomFacts, count: number, supplies: Supplies): Question[] {
  const out: Question[] = []
  const add = (question: Question | null) => { if (question && out.length < count) out.push(question) }
  if ('customWordId' in word) {
    for (const kind of shuffle(['meaning', 'word', 'spelling', 'gap'] as const)) add(buildCustomQuestion(word, kind, supplies))
  } else {
    for (const kind of shuffle<Kind>(['meaning', 'word', 'synonym', 'antonym', 'gap', 'spelling'])) add(buildQuestion(word, kind, supplies))
  }
  return out
}

export function introduce(word: Facts | CustomFacts): Intro {
  if ('customWordId' in word) {
    return {
      word: { wordId: null, synsetId: null, customWordId: word.customWordId },
      lemma: word.term, pos: null, gloss: word.explanation, example: word.example, close: [], opposite: [],
    }
  }
  return {
    word: { wordId: word.wordId, synsetId: word.synsetId, customWordId: null },
    lemma: word.lemma, pos: word.pos, gloss: word.gloss, example: word.examples[0] ?? null,
    close: word.synonyms.slice(0, 6).map((s) => s.lemma), opposite: word.opposites.slice(0, 4).map((o) => o.lemma),
  }
}

/** Synonym pairs where no word also fits another pair. */
export function buildPairs(words: Facts[], related: Map<string, Set<string>>, count: number): Question[] {
  const pairs: Question[] = []
  const used: { left: string; right: string; related: Set<string> }[] = []
  for (const word of words) {
    if (pairs.length === count) break
    const right = goodSynonyms(word)[0]
    const closeToLeft = related.get(word.lemma)
    const closeToRight = right && related.get(right.lemma)
    if (!closeToLeft || !closeToRight) continue
    const all = new Set([...closeToLeft, ...closeToRight, word.lemma, right.lemma])
    if (used.some((u) => all.has(u.left) || all.has(u.right) || u.related.has(word.lemma) || u.related.has(right.lemma))) continue
    used.push({ left: word.lemma, right: right.lemma, related: all })
    pairs.push({
      word: { wordId: word.wordId, synsetId: word.synsetId, customWordId: null },
      kind: 'match', pos: word.pos, prompt: word.lemma, hint: null, options: [], answer: right.lemma,
      reveal: { lemma: word.lemma, gloss: word.gloss },
    })
  }
  return pairs
}
