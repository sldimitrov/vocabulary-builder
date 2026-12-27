// What the server and the browser have to agree on. The browser uses it to react at once; the server decides.
// Keep it free of imports and of anything that only exists on one side.

export type Mode = 'practice' | 'sprint' | 'match' | 'spelling'
/** Own words are dictionary words on none of someone's groups' lists. Their teachers never see how those are going. */
export type Words = 'group' | 'own'
export type Kind = 'meaning' | 'word' | 'synonym' | 'antonym' | 'gap' | 'spelling' | 'match'

/** A dictionary word in one meaning (wordId and synsetId), or a teacher's own word (customWordId). */
export type WordRef = { wordId: string | null; synsetId: string | null; customWordId: string | null }

export type Question = {
  word: WordRef
  kind: Kind
  /** Null for a teacher's own words. */
  pos: string | null
  prompt: string
  hint: string | null
  /** Empty when the answer is typed. */
  options: string[]
  answer: string
  /** Shown after answering. */
  reveal: { lemma: string; gloss: string }
}

/** Shown before the first questions about a word. */
export type Intro = { word: WordRef; lemma: string; pos: string | null; gloss: string; example: string | null; close: string[]; opposite: string[] }

/** In a match round every question is one pair: the prompt goes with the answer. */
export type Round = { id: string; mode: Mode; intros: Intro[]; questions: Question[] }

/** `best` is the highest score before this round, or null on a first play. Practice has no score. */
export type Result = { score: number | null; best: number | null; correct: number; total: number; seconds: number }

export type PlacementWord = { wordId: string; level: number }

export type Request =
  /** `words` and `list` are only for practice: what a teacher gave them, their own, or one list. Without them, everything. */
  | { action: 'start'; mode: Mode; words?: Words; list?: string }
  /** `position` is the question's place in the round. `attempt` counts up from 0 for each question. */
  | { action: 'answer'; round: string; position: number; attempt: number; given: string }
  /** "I know it already", for a word that was introduced. */
  | { action: 'known'; round: string; word: WordRef }
  | { action: 'finish'; round: string }
  /** The placement: the words that were shown, and the ids of those they know. */
  | { action: 'place'; shown: PlacementWord[]; known: string[] }

export const SPRINT_SECONDS = 60

export const keyOf = (word: WordRef) => word.customWordId ?? `${word.wordId} ${word.synsetId}`

/** Forgiving about case, accents, spaces and the curly apostrophes phones type. */
const plain = (text: string) =>
  text.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ')

export const isRight = (question: Question, given: string) =>
  question.options.length > 0 || question.kind === 'match' ? given === question.answer : plain(given) === plain(question.answer)

/** Climbs while most words at a level are familiar, and stops at the first level that isn't. */
export function placementLevel(shown: PlacementWord[], known: ReadonlySet<string>): number {
  let level = 1
  while (level < 6) {
    const at = shown.filter((w) => w.level === level)
    if (!at.length || at.filter((w) => known.has(w.wordId)).length / at.length < 0.7) break
    level++
  }
  return level
}

/** Every five right in a row raise the multiplier, up to 4. `run` is how many were right just before this one. */
export const multiplier = (run: number) => Math.min(4, 1 + Math.floor(run / 5))

export function sprintScore(answers: boolean[]): number {
  let score = 0
  let run = 0
  for (const right of answers) {
    if (right) score += 10 * multiplier(run++)
    else run = 0
  }
  return score
}

export const matchScore = (seconds: number, misses: number) => Math.max(10, 300 - seconds * 3 - misses * 15)
