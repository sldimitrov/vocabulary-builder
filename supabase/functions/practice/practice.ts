/** What the app can ask for while practising. The person has already been identified in index.ts. */
import {
  alternatives, buildCustomQuestion, buildPairs, buildQuestion, goodSynonyms, introduce, isTranslated, mixed, poolFor, shuffle,
  type Candidate, type CustomFacts, type Facts, type Supplies,
} from './questions.ts'
import {
  SPRINT_SECONDS, isRight, keyOf, matchScore, placementLevel, sprintScore,
  type Kind, type Mode, type PlacementWord, type Question, type Result, type Round, type WordRef, type Words,
} from './rules.ts'
import { knownSchedule, newSchedule, review, type Schedule } from './schedule.ts'

/** Calls one of the database functions in the practice migration. */
export type Rpc = (name: string, args: Record<string, unknown>) => Promise<any>
/** Something the app should not have sent. The message is for developers. */
export class BadRequest extends Error {}

type Queued = WordRef & { level: number | null; dueAt: string | null; started: boolean; own: boolean }

const MODES: unknown[] = ['practice', 'sprint', 'match', 'spelling'] satisfies Mode[]
/** About three minutes: up to 5 new words, asked twice, and the rest are words that are due. */
const NEW_WORDS = 5
const SESSION_QUESTIONS = 15
const SPRINT_QUESTIONS = 50
const PAIRS = 6
const SPELLING_WORDS = 8
/** Level for someone who hasn't set one, and whose words don't tell us yet: A2, where our first students start. */
const DEFAULT_LEVEL = 2
/** Answers travel over slow connections, so the last ones may arrive after the minute is over. */
const SPRINT_GRACE_SECONDS = 15
/** Typed questions need no wrong options. */
const NO_OPTIONS: Supplies = { pools: new Map(), related: new Map(), own: [] }
/** How many of the group's own words to pick wrong translations from. */
const OWN_POOL = 80

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isUuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
const isCount = (value: unknown, max: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max

export async function handle(rpc: Rpc, person: string, input: unknown, now = Date.now()): Promise<unknown> {
  if (!isObject(input)) throw new BadRequest('Expected an object')
  if (input.action === 'start') {
    if (!MODES.includes(input.mode)) throw new BadRequest('Unknown mode')
    if (input.words !== undefined && input.words !== 'group' && input.words !== 'own') throw new BadRequest('Unknown words')
    if (input.list !== undefined && !isUuid(input.list)) throw new BadRequest('Unknown list')
    if (input.list !== undefined && input.mode === 'practice') return startList(rpc, person, input.list, now)
    return start(rpc, person, input.mode as Mode, input.words, now)
  }
  if (input.action === 'place') return place(rpc, person, input, now)
  if (!isUuid(input.round)) throw new BadRequest('Unknown round')
  switch (input.action) {
    case 'answer': return answer(rpc, person, input.round, input, now)
    case 'known': return markKnown(rpc, person, input.round, input.word, now)
    case 'finish': return finish(rpc, person, input.round)
    default: throw new BadRequest('Unknown action')
  }
}

// Starting --------------------------------------------------------------------------------------

async function start(rpc: Rpc, person: string, mode: Mode, words: Words | undefined, now: number): Promise<Round> {
  const [queue, level]: [Queued[], number | null] = await Promise.all([rpc('practice_queue', { person }), rpc('practice_level', { person })])
  const { questions, intros = [] } =
    mode === 'practice' ? await session(rpc, words ? queue.filter((w) => w.own === (words === 'own')) : queue, now, words === 'own' && level ? { person, level } : null)
    : mode === 'sprint' ? { questions: await sprint(rpc, queue, level) }
    : mode === 'match' ? { questions: await match(rpc, queue, level) }
    : { questions: await spelling(rpc, queue, level) }
  return begin(rpc, person, mode, questions, intros)
}

/** One list. Someone who chose it wants to go over it now, so words that aren't due yet fill the room that's left. */
async function startList(rpc: Rpc, person: string, list: string, now: number): Promise<Round> {
  const [queue, keys]: [Queued[], string[]] = await Promise.all([rpc('practice_queue', { person }), rpc('practice_list', { person, list })])
  const listed = new Set(keys)
  const { questions, intros } = await session(rpc, queue.filter((w) => listed.has(keyOf(w))), now, null, queue)
  return begin(rpc, person, 'practice', questions, intros)
}

async function begin(rpc: Rpc, person: string, mode: Mode, questions: Question[], intros: Round['intros']): Promise<Round> {
  // Nothing to play means nothing to keep.
  const id: string = questions.length ? await rpc('create_round', { person, mode, questions }) : ''
  return { id, mode, intros, questions }
}

/**
 * `suggest` fills up with new words at someone's level, but only while the words that are due leave room.
 * `everything` is for practising one list: `queue` is that list, which also brings words early, and wrong options come from the rest.
 */
async function session(rpc: Rpc, queue: Queued[], now: number, suggest: { person: string; level: number } | null, everything?: Queued[]) {
  const fresh = queue.filter((w) => !w.started).slice(0, NEW_WORDS)
  if (suggest) {
    const waiting = queue.filter((w) => w.started && Date.parse(w.dueAt!) <= now).length
    const amount = Math.min(NEW_WORDS - fresh.length, Math.floor((SESSION_QUESTIONS - waiting) / 2) - fresh.length)
    if (amount > 0) {
      const found: (WordRef & { level: number })[] = await rpc('suggest_words', { person: suggest.person, from_level: suggest.level, amount })
      fresh.push(...found.map((w) => ({ ...w, dueAt: null, started: false, own: true })))
    }
  }
  const started = queue.filter((w) => w.started && (everything || Date.parse(w.dueAt!) <= now))
  if (everything) started.sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))
  const due = started.slice(0, SESSION_QUESTIONS - 2 * fresh.length)
  const facts = await factsFor(rpc, [...fresh, ...due])
  const find = (words: Queued[]) => words.flatMap((w) => facts.get(keyOf(w)) ?? [])
  const supplies = await suppliesFor(rpc, [...facts.values()], everything ?? queue)

  const [newWords, reviews] = [find(fresh), find(due)]
  const rounds = newWords.map((w) => mixed(w, 2, supplies))
  // Every new word once, along with the words that are due, then every new word again in a different way.
  const first = [...rounds.flatMap((r) => r[0] ?? []), ...reviews.flatMap((w) => mixed(w, 1, supplies))]
  return { intros: newWords.map(introduce), questions: [...shuffle(first), ...shuffle(rounds.flatMap((r) => r[1] ?? []))] }
}

async function sprint(rpc: Rpc, queue: Queued[], level: number | null) {
  const words = (await gameWords(rpc, queue, level, 40, 160)).filter((w) => goodSynonyms(w).length).slice(0, SPRINT_QUESTIONS + 10)
  return ask(words, 'synonym', await suppliesFor(rpc, words), SPRINT_QUESTIONS)
}

async function match(rpc: Rpc, queue: Queued[], level: number | null) {
  const words = (await gameWords(rpc, queue, level, 20, 80)).filter((w) => goodSynonyms(w).length).slice(0, PAIRS * 6)
  const related = await relatedTo(rpc, words.flatMap((w) => [w.lemma, goodSynonyms(w)[0]!.lemma]))
  return buildPairs(words, related, PAIRS)
}

async function spelling(rpc: Rpc, queue: Queued[], level: number | null) {
  const own = shuffle([...(await factsFor(rpc, shuffle(queue).slice(0, 40))).values()])
  const extra = own.length < SPELLING_WORDS ? await gameWords(rpc, queue, level, 0, 20) : []
  return [...own, ...extra.filter((w) => !own.some((o) => 'wordId' in o && o.wordId === w.wordId))]
    .flatMap((w) => ('wordId' in w ? buildQuestion(w, 'spelling', NO_OPTIONS) : buildCustomQuestion(w, 'spelling', NO_OPTIONS)) ?? [])
    .slice(0, SPELLING_WORDS)
}

function ask(words: Facts[], kind: Kind, supplies: Supplies, max: number) {
  return words.flatMap((w) => buildQuestion(w, kind, supplies) ?? []).slice(0, max)
}

/** The person's own words mixed with others around their level. */
async function gameWords(rpc: Rpc, queue: Queued[], set: number | null, own: number, others: number): Promise<Facts[]> {
  const levels = queue.flatMap((w) => w.level ?? [])
  const level = set ?? (levels.length ? Math.round(levels.reduce((a, b) => a + b, 0) / levels.length) : DEFAULT_LEVEL)
  const wish = { pos: null, from: Math.max(1, level - 1), to: Math.min(6, level + 1), count: others }
  const [random]: Candidate[][] = await rpc('random_words', { wishes: [wish] })
  const mine = shuffle(queue.filter((w) => w.wordId)).slice(0, own)
  const refs = [...mine, ...random!.filter((r) => !mine.some((m) => m.wordId === r.wordId))]
  return shuffle(await dictionaryFacts(rpc, refs))
}

// Reading words ---------------------------------------------------------------------------------

const dictionaryFacts = (rpc: Rpc, refs: { wordId: string | null; synsetId: string | null }[]): Promise<Facts[]> =>
  refs.length
    ? rpc('word_facts', { refs: refs.map(({ wordId, synsetId }) => ({ wordId, synsetId })) })
    : Promise.resolve([])

async function factsFor(rpc: Rpc, refs: WordRef[]): Promise<Map<string, Facts | CustomFacts>> {
  const custom = refs.flatMap((r) => r.customWordId ?? [])
  const [words, own] = await Promise.all([
    dictionaryFacts(rpc, refs.filter((r) => r.wordId)),
    custom.length ? (rpc('custom_word_facts', { ids: custom }) as Promise<CustomFacts[]>) : [],
  ])
  return new Map<string, Facts | CustomFacts>([
    ...words.map((w) => [keyOf({ ...w, customWordId: null }), w] as const),
    ...own.map((w) => [w.customWordId, w] as const),
  ])
}

async function relatedTo(rpc: Rpc, lemmas: string[]): Promise<Map<string, Set<string>>> {
  if (!lemmas.length) return new Map()
  const related: Record<string, string[]> = await rpc('related_words', { lemmas })
  return new Map(Object.entries(related).map(([lemma, words]) => [lemma, new Set(words)]))
}

async function suppliesFor(rpc: Rpc, words: (Facts | CustomFacts)[], queue: Queued[] = []): Promise<Supplies> {
  const dictionary = words.filter((w): w is Facts => 'wordId' in w)
  const translated = words.filter((w): w is CustomFacts => 'customWordId' in w && isTranslated(w))
  const wishes = new Map(dictionary.map((w) => { const { key, wish } = poolFor(w); return [key, wish] }))
  const others = translated.length ? shuffle(queue.flatMap((w) => w.customWordId ?? [])).slice(0, OWN_POOL) : []
  const [pools, related, own] = await Promise.all([
    wishes.size ? (rpc('random_words', { wishes: [...wishes.values()] }) as Promise<Candidate[][]>) : [],
    relatedTo(rpc, [...dictionary.map((w) => w.lemma), ...translated.flatMap((w) => alternatives(w.term))]),
    others.length ? (rpc('custom_word_facts', { ids: others }) as Promise<CustomFacts[]>) : [],
  ])
  return { pools: new Map([...wishes.keys()].map((key, i) => [key, pools[i]!])), related, own }
}

// Placement -------------------------------------------------------------------------------------

async function place(rpc: Rpc, person: string, { shown, known }: Record<string, unknown>, now: number) {
  const isId = (value: unknown): value is string => typeof value === 'string' && value.length <= 100
  const isWord = (value: unknown): value is PlacementWord => isObject(value) && isId(value.wordId) && isCount(value.level, 6) && value.level >= 1
  if (!Array.isArray(shown) || shown.length > 60 || !shown.every(isWord) || !Array.isArray(known) || !known.every(isId)) throw new BadRequest('Invalid placement')
  const marked = new Set(known)
  const level = placementLevel(shown, marked)
  await rpc('save_placement', { person, level, known: shown.map((w) => w.wordId).filter((id) => marked.has(id)), card: knownSchedule(now) })
  return { level }
}

// Playing ---------------------------------------------------------------------------------------

async function openRound(rpc: Rpc, person: string, round: string): Promise<{ mode: Mode; questions: Question[] }> {
  const open = await rpc('open_round', { person, round })
  if (!open) throw new BadRequest('This round is over, or not yours')
  return open
}

async function answer(rpc: Rpc, person: string, round: string, input: Record<string, unknown>, now: number) {
  const { position, attempt, given } = input
  if (!isCount(position, 100) || !isCount(attempt, 50) || typeof given !== 'string' || given.length > 300) throw new BadRequest('Invalid answer')
  const { mode, questions } = await openRound(rpc, person, round)
  const question = questions[position]
  if (!question) throw new BadRequest('No such question')

  const correct = isRight(question, given)
  const card: Schedule | null = await rpc('find_card', { person, word: question.word })
  // Practice adds the word to your cards; games only move the ones already there.
  const current = card ?? (mode === 'practice' ? newSchedule(now) : null)
  // A pair counts once, by the first try. Trying the rest until one fits proves nothing.
  const next = current && !(mode === 'match' && attempt > 0) ? review(current, correct, now) : null
  await rpc('save_answer', {
    person, round, at: position, attempt, word: question.word, kind: question.kind, given, correct,
    card: next,
  })
  return { correct }
}

async function markKnown(rpc: Rpc, person: string, round: string, word: unknown, now: number) {
  const { mode, questions } = await openRound(rpc, person, round)
  const key = isObject(word) ? keyOf(word as WordRef) : ''
  const asked = questions.find((q) => keyOf(q.word) === key)
  if (mode !== 'practice' || !asked) throw new BadRequest('That word is not in this round')
  // Only for new words: one that's already being practised has to prove itself.
  if (!(await rpc('find_card', { person, word: asked.word }))) await rpc('save_card', { person, word: asked.word, card: knownSchedule(now) })
  return { ok: true }
}

type Answered = { position: number; attempt: number; correct: boolean; seconds: number }

async function finish(rpc: Rpc, person: string, round: string): Promise<Result> {
  const played: { mode: Mode; score: number | null; finished: boolean; questions: number | null; best: number | null; answers: Answered[] } | null =
    await rpc('round_answers', { person, round })
  if (!played) throw new BadRequest('No such round')
  const { mode, answers } = played
  const first = answers.filter((a) => a.attempt === 0)
  const seconds = Math.floor(Math.max(0, ...answers.map((a) => Number(a.seconds))))
  // Each miss in Match was saved for both words that were mixed up.
  const misses = answers.filter((a) => !a.correct).length / 2

  let score = played.score
  if (!played.finished) {
    if (mode === 'match' && new Set(answers.filter((a) => a.correct).map((a) => a.position)).size !== played.questions) {
      throw new BadRequest('Not every pair is matched')
    }
    score =
      mode === 'sprint' ? sprintScore(first.filter((a) => Number(a.seconds) <= SPRINT_SECONDS + SPRINT_GRACE_SECONDS).map((a) => a.correct))
      : mode === 'match' ? matchScore(seconds, Math.ceil(misses))
      : mode === 'spelling' ? first.filter((a) => a.correct).length * 10
      : null
    await rpc('close_round', { person, round, score })
  }
  return { score, best: played.best, correct: first.filter((a) => a.correct).length, total: first.length, seconds }
}
