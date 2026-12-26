// Builds the English dictionary from public word data, as CSV files ready for load.sql.
// Run it from anywhere with Node 24 or newer: node supabase/dictionary/build.mts
// Downloads are kept in data/raw and checked, so every build gives the same result.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { add, mainMeaning, neverTeach, teach } from './corrections.mts'

const DATA = join(import.meta.dirname, 'data')
const SOURCES = {
  // Words, meanings, examples and links between them. A new edition comes out about once a year.
  wordnet: {
    url: 'https://github.com/globalwordnet/english-wordnet/releases/download/2026-edition/english-wordnet-2026-json.zip',
    sha256: '126d271824ccfb57a991bbdfdf4d73b2662bda54b461a010b1aed83eb2a04597',
  },
  // The original WordNet 3.0. Only it says how often each meaning was seen in real texts.
  princeton: {
    url: 'https://raw.githubusercontent.com/nltk/nltk_data/550b6625bcef1f2abff2ff770a5a0d272c9c6b2a/packages/corpora/wordnet.zip',
    sha256: 'cbda5ea6eef7f36a97a43d4a75f85e07fccbb4f23657d27b4ccbc93e2646ab59',
  },
  // The 50,000 most common word forms in film and TV subtitles, most common first.
  frequency: {
    url: 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/en/en_50k.txt',
    sha256: '5351ff405b1126ef555791dd4d9798a48e3e9a501a9fc481a9da957752cfb458',
  },
}

type Pos = 'n' | 'v' | 'a' | 'r'
type Synset = { id: string; pos: Pos; gloss: string; examples: string[]; similar: string[]; sensitive: boolean }
type Sense = { synset: Synset; weight: number }
type Word = { lemma: string; pos: Pos; senses: Sense[] }
type Relation = [from: string, to: string, type: 'similar' | 'antonym', fromLemma: string | null, toLemma: string | null]

// The parts of Open English WordNet's files that we use.
type SourceEntry = Record<string, { form?: string[]; sense: { id: string; synset: string; antonym?: string[] }[] }>
type SourceSynset = { partOfSpeech: string; definition: string[]; example?: (string | { text: string })[]; similar?: string[] }


// Reading the sources ---------------------------------------------------------------------------

async function download({ url, sha256 }: { url: string; sha256: string }): Promise<Buffer> {
  const file = join(DATA, 'raw', url.split('/').at(-1)!)
  let body = existsSync(file) ? readFileSync(file) : null
  if (!body) {
    console.log(`Downloading ${url}`)
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`)
    body = Buffer.from(await response.arrayBuffer())
  }
  if (createHash('sha256').update(body).digest('hex') !== sha256) throw new Error(`Not the file we expected: ${url} (${file})`)
  writeFileSync(file, body)
  return body
}

/** Reads a zip into memory; entry names are only used as lookup keys, never as paths. */
function unzip(zip: Buffer): Map<string, string> {
  const files = new Map<string, string>()
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
  if (end < 0) throw new Error('Not a zip file')
  let at = zip.readUInt32LE(end + 16)
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const method = zip.readUInt16LE(at + 10)
    const size = zip.readUInt32LE(at + 20)
    const nameLength = zip.readUInt16LE(at + 28)
    const local = zip.readUInt32LE(at + 42)
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength)
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    const body = zip.subarray(start, start + size)
    files.set(name, (method === 8 ? inflateRawSync(body) : body).toString('utf8'))
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32)
  }
  return files
}

/** How often each meaning was seen, by its sense key, and all capitalised names. */
function readPrinceton(files: Map<string, string>) {
  const lines = (name: string) => files.get(`wordnet/${name}`)!.split('\n')
  const seen = new Map<string, number>()
  for (const line of lines('index.sense')) {
    const [key, , , count] = line.trim().split(' ')
    if (key && Number(count)) seen.set(key, Number(count))
  }
  const names = new Set(lines('data.noun').flatMap((line) => line.split('|')[0].match(/(?<= )[A-Z][a-z]+(?= )/g) ?? []))
  return { seen, names }
}

/** Meanings we keep in the dictionary but never teach or use in questions. */
const SENSITIVE_GLOSS =
  /\b(offensive|derogatory|disparag\w+|obscene|obscenity|vulgar|slur|ethnic|sexual\w*|copulat\w+|prostitut\w+|genital\w*|masturbat\w+|orgasm|semen|ejaculat\w+|sex organs?|penis|vagina|vulva|anus|breasts?|nipple|feces|excrement|defecat\w+|rape)\b/i
const SENSITIVE_WORDS = new Set(
  'bitch bastard ass arse asshole cock dick pussy cunt tit tits whore slut prick piss pish crap nigger fag faggot dyke screw bang balls bugger wank turd hooker negro nazi scumbag perv spaz boob badass phallus'.split(' '),
)
const isRude = (lemma: string) => SENSITIVE_WORDS.has(lemma.toLowerCase()) || /fuck|shit/i.test(lemma)

function readWordnet(files: Map<string, string>, seen: Map<string, number>) {
  const entries: [string, SourceEntry][] = []
  const synsets = new Map<string, Synset>()
  const lemmas = new Map<string, string[]>()
  const sources: [string, SourceSynset][] = []
  for (const [name, text] of files) {
    const file = name.split('/').at(-1)!
    if (!file.endsWith('.json') || file === 'frames.json') continue
    if (file.startsWith('entries-')) entries.push(...Object.entries(JSON.parse(text) as Record<string, SourceEntry>))
    else sources.push(...Object.entries(JSON.parse(text) as Record<string, SourceSynset>))
  }
  const bySense = new Map<string, { lemma: string; synset: string }>()
  for (const [lemma, entry] of entries) {
    for (const sense of Object.values(entry).flatMap((part) => part.sense)) {
      bySense.set(sense.id, { lemma, synset: sense.synset })
      lemmas.set(sense.synset, [...(lemmas.get(sense.synset) ?? []), lemma])
    }
  }
  for (const [id, s] of sources) {
    synsets.set(id, {
      id,
      pos: (s.partOfSpeech === 's' ? 'a' : s.partOfSpeech) as Pos, // "s" is an adjective close to a main one
      gloss: s.definition[0],
      examples: (s.example ?? []).map((example) => (typeof example === 'string' ? example : example.text)),
      similar: s.similar ?? [],
      sensitive: SENSITIVE_GLOSS.test(s.definition[0]) || (lemmas.get(id) ?? []).some((lemma) => SENSITIVE_WORDS.has(lemma.toLowerCase())),
    })
  }

  const words = new Map<string, Word>()
  const irregular = new Map<string, string[]>() // "went" comes from "go"
  const relations: Relation[] = [...synsets.values()].flatMap((s) => s.similar.map((to): Relation => [s.id, to, 'similar', null, null]))
  for (const [lemma, entry] of entries) {
    for (const [key, { form = [], sense }] of Object.entries(entry)) {
      const pos = key[0] as Pos // "n-1" and "n-2" are nouns that sound different, such as "bass"
      const word = words.get(`${lemma}:${pos}`) ?? { lemma, pos, senses: [] }
      words.set(`${lemma}:${pos}`, word)
      for (const f of form) irregular.set(f, [...(irregular.get(f) ?? []), lemma])
      for (const s of sense) {
        // Most often seen first, otherwise in the source's order.
        word.senses.push({ synset: synsets.get(s.synset)!, weight: (seen.get(s.id) ?? 0) - (word.senses.length + 1) / 1000 })
        for (const opposite of s.antonym ?? []) {
          const to = bySense.get(opposite)!
          relations.push([s.synset, to.synset, 'antonym', lemma, to.lemma])
        }
      }
    }
  }
  for (const word of words.values()) word.senses.sort((a, b) => b.weight - a.weight)
  return { synsets, words, relations, irregular }
}


// Deciding levels and what to teach -------------------------------------------------------------

/** Last frequency rank of A1, A2, B1, B2 and C1; the rest is C2. Estimates, not official CEFR lists. */
const LEVEL_LIMITS = [1000, 2500, 5000, 10000, 20000]
const levelForRank = (rank: number) => LEVEL_LIMITS.filter((limit) => rank > limit).length + 1

/** Lower case without accents, for searching. The function search_words does the same to what people type. */
const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/**
 * Words an English form could come from. "laying" is listed as a noun (egg-laying), but it is common
 * in subtitles because of "lay", so its frequency says nothing about the noun.
 */
function baseForms(lemma: string, pos: Pos, irregular: Map<string, string[]>): string[] {
  const endings: [RegExp, string][] = [[/ies$/, 'y'], [/es$/, ''], [/s$/, ''], [/ied$/, 'y'], [/(ed|ing)$/, '']]
  if (pos === 'a' || pos === 'r') endings.push([/i(er|est)$/, 'y'], [/(er|est)$/, ''])
  const stems = endings.filter(([end]) => end.test(lemma)).map(([end, to]) => lemma.replace(end, to))
  const bases = stems.flatMap((s) => [s, `${s}e`, s.replace(/(.)\1$/, '$1')])
  return [...(irregular.get(lemma) ?? []), ...bases].filter((b) => b.length > 1 && b !== lemma)
}

const GRAMMAR_RANK = 60 // "the", "you", "at"
/**
 * A very common word never seen in the original WordNet's texts is usually common for another reason:
 * a name ("Jimmy", also a crowbar) or a form of another word.
 */
const COMMON_RANK = 4000
const timesSeen = (word: Word) => word.senses.reduce((sum, s) => sum + Math.max(0, s.weight), 0)

function pickTeachable(words: Map<string, Word>, ranks: Map<string, number>, names: Set<string>, irregular: Map<string, string[]>) {
  const best = new Map<string, number>()
  for (const word of words.values()) best.set(word.lemma, Math.max(best.get(word.lemma) ?? 0, timesSeen(word)))

  const teachable = new Set<string>()
  for (const [key, word] of words) {
    const { lemma, pos } = word
    const rank = ranks.get(lemma)
    if (!rank || rank <= GRAMMAR_RANK || !/^\p{Ll}{3,}$/u.test(lemma)) continue
    if (word.senses[0].synset.sensitive || isRude(lemma) || neverTeach.includes(lemma)) continue
    const seen = timesSeen(word)
    const bases = baseForms(lemma, pos, irregular).filter((base) => best.has(base))
    const suspicious = bases.length > 0 || names.has(lemma[0].toUpperCase() + lemma.slice(1))
    if (rank <= COMMON_RANK && seen < 1 && (lemma.length <= 4 || suspicious)) continue
    if (seen < best.get(lemma)! * 0.25) continue // a word's rare part of speech, such as "house" as a verb
    if (seen < Math.max(0, ...bases.map((base) => best.get(base)!)) * 0.1) continue
    teachable.add(key)
  }
  return teachable
}

function applyCorrections(synsets: Map<string, Synset>, words: Map<string, Word>) {
  for (const { lemma, pos, gloss, examples } of add) {
    const key = `${lemma}:${pos}`
    if (words.has(key)) throw new Error(`corrections.mts adds "${key}", but the word data has it now`)
    const synset: Synset = { id: `own-${lemma}-${pos}`, pos, gloss, examples, similar: [], sensitive: false }
    synsets.set(synset.id, synset)
    words.set(key, { lemma, pos, senses: [{ synset, weight: 0 }] })
  }
  for (const [key, start] of Object.entries(mainMeaning)) {
    const senses = words.get(key)?.senses ?? []
    const at = senses.findIndex((s) => s.synset.gloss.startsWith(start))
    if (at < 0) throw new Error(`corrections.mts: "${key}" has no meaning starting with "${start}"`)
    senses.unshift(...senses.splice(at, 1))
  }
  for (const key of teach) if (!words.has(key)) throw new Error(`corrections.mts teaches "${key}", which the word data doesn't have`)
}


// Writing the files -----------------------------------------------------------------------------

type Value = string | number | boolean | null
function write(name: string, rows: Value[][]) {
  // An empty field is null; anything else is quoted.
  const field = (value: Value) => (value === null ? '' : `"${String(value).replaceAll('"', '""')}"`)
  writeFileSync(join(DATA, `${name}.csv`), rows.map((row) => `${row.map(field).join(',')}\n`).join(''))
  console.log(`${name}: ${rows.length.toLocaleString('en')}`)
}

mkdirSync(join(DATA, 'raw'), { recursive: true })
const [wordnetFile, princetonFile, frequencyFile] = await Promise.all([
  download(SOURCES.wordnet),
  download(SOURCES.princeton),
  download(SOURCES.frequency),
])
const { seen, names } = readPrinceton(unzip(princetonFile))
const { synsets, words, relations, irregular } = readWordnet(unzip(wordnetFile), seen)
const ranks = new Map(frequencyFile.toString('utf8').split('\n').map((line, i) => [line.split(' ')[0], i + 1]))

applyCorrections(synsets, words)
const teachable = pickTeachable(words, ranks, names, irregular)
for (const key of [...teach, ...add.map((word) => `${word.lemma}:${word.pos}`)]) teachable.add(key)

write('synsets', [...synsets.values()].map((s) => [s.id, s.pos, s.gloss, JSON.stringify(s.examples), s.sensitive]))
write('words', [...words].map(([key, { lemma, pos, senses }]) => {
  const rank = ranks.get(lemma) ?? null
  return [`en:${key}`, 'en', lemma, fold(lemma), pos, rank, rank && levelForRank(rank), teachable.has(key), senses[0].synset.id]
}))
write('senses', [...words].flatMap(([key, { senses }]) => senses.map((s, i) => [`en:${key}`, s.synset.id, i])))
write('relations', relations)
console.log(`worth teaching: ${teachable.size.toLocaleString('en')}`)
