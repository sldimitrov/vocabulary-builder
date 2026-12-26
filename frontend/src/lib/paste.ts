// Reads a word table that a teacher pasted, from Word, Excel, Google Docs, a PDF or plain text.
// Copied tables come in many shapes, so the teacher always checks the result before anything is saved.

export type Pair = { term: string; explanation: string }
export type Topic = { title: string; words: Pair[] }
export type Skipped = { line: string; why: 'forms' | 'long' | 'unread' }
export type Pasted = { topics: Topic[]; skipped: Skipped[] }

/** The same limits as in the database. */
export const MAX_TITLE = 80
const MAX_TERM = 80
const MAX_EXPLANATION = 300

type Line = { text: string; pairs: Pair[] }

const LATIN = /\p{Script=Latin}/u
/** A letter of another alphabet, such as Cyrillic. */
const OTHER = /(?!\p{Script=Latin})\p{L}/u
/** Pairs in two alphabets, even several on one line: "I understand. Разбирам. I don't know. Не знам." */
const TWO_ALPHABETS = /(\p{Script=Latin}(?:(?!(?!\p{Script=Latin})\p{L}).)*?)\s+((?!\p{Script=Latin})\p{L}.*?)(?=\s+\p{Script=Latin}|$)/gu
const NUMBERING = /^\s*(?:\d+[.)]|[•·*–—-])\s+/
const HEADERS = new Set(['english', 'word', 'words', 'translation', 'meaning', 'definition', 'bulgarian', 'английски', 'български', 'дума', 'думи', 'превод', 'значение'])

const tidy = (text: string) => text.replace(/\s+/g, ' ').replace(/^(?:[-–—=:]\s+)+|(?:\s*[=:]|\s+[-–—])+$/g, '').trim()
/** The English goes first, whichever column it was in. */
const pair = (a: string, b: string): Pair => {
  const [term, explanation] = [tidy(a), tidy(b)]
  return OTHER.test(term) && !OTHER.test(explanation) ? { term: explanation, explanation: term } : { term, explanation }
}
const isHeader = ({ term, explanation }: Pair) => HEADERS.has(term.toLowerCase()) && HEADERS.has(explanation.toLowerCase())
const sameWord = (a: Pair, b: Pair) => a.term.toLowerCase() === b.term.toLowerCase() && a.explanation.toLowerCase() === b.explanation.toLowerCase()

/** Cells next to each other, or two alphabets. */
function inColumns(text: string): Pair[] {
  const cells = text.split('\t').map((cell) => cell.trim()).filter((cell) => /\p{L}/u.test(cell))
  if (cells.length > 1) return [pair(cells[0]!, cells[1]!)]
  const line = (cells[0] ?? '').replace(NUMBERING, '')
  const found = [...line.matchAll(TWO_ALPHABETS)].map((m) => pair(m[1]!, m[2]!))
  if (found.length || !LATIN.test(line)) return found
  const reversed = /^((?!\p{Script=Latin})\p{L}\P{Script=Latin}*)\s+(\p{Script=Latin}.*)$/u.exec(line)
  return reversed ? [pair(reversed[1]!, reversed[2]!)] : []
}

/** "abroad - in another country" */
function withDash(text: string): Pair[] {
  const parts = /^(.+?)(?:\s+[-–—=]\s+|\s*[:=]\s+)(.+)$/u.exec(text.replace(NUMBERING, ''))
  return parts ? [pair(parts[1]!, parts[2]!)] : []
}

/** Every cell on its own line: the word, then its translation. */
function byTurns(texts: string[]): Line[] {
  const lines: Line[] = []
  for (let i = 0; i < texts.length; i++) {
    const [text, next = ''] = [texts[i]!, texts[i + 1]]
    const together = LATIN.test(text) && !OTHER.test(text) && OTHER.test(next) && !LATIN.test(next)
    lines.push({ text, pairs: together ? [pair(text, next)] : [] })
    if (together) i++
  }
  return lines
}

export function readPaste(pasted: string): Pasted {
  const texts = pasted.split(/[\r\n\f\u2028\u2029]+/).filter((line) => line.trim())
  const read = (how: (text: string) => Pair[]) => texts.map((text): Line => ({ text: text.trim(), pairs: how(text) }))
  const count = (lines: Line[]) => lines.filter((line) => line.pairs.length).length
  // The way that explains the most lines wins; the first ones are the most reliable.
  let lines = read(inColumns)
  const turns = byTurns(texts.map((text) => text.trim()))
  // One column after the other also gives a pair, where they meet. It would be a wrong one.
  if (count(turns) > count(lines) && count(turns) * 2 > turns.length) lines = turns
  const dashes = read(withDash)
  if (count(dashes) > count(lines)) lines = dashes

  const headed = lines.some((line) => line.pairs.some(isHeader))
  const topics: Topic[] = []
  const skipped: Skipped[] = []
  let topic: Topic | null = null
  let above: string | null = null // a line without a pair: the next topic's title, or something we can't read
  const open = (title: string) => {
    topic = topics.find((t) => t.title === title) ?? null
    if (!topic) topics.push((topic = { title, words: [] }))
    return topic
  }
  const giveUp = () => {
    if (above && topic) skipped.push({ line: above, why: 'unread' })
    above = null
  }

  for (const { text, pairs } of lines) {
    if (!pairs.length) {
      giveUp()
      above = /\p{L}/u.test(text) ? tidy(text) : null
      continue
    }
    if (pairs.some(isHeader)) {
      open((above ?? '').slice(0, MAX_TITLE))
      above = null
      continue
    }
    // Before the first header there's only the document's own title.
    if (headed && !topic) { above = null; continue }
    if (above && !headed) {
      open(above.slice(0, MAX_TITLE))
      above = null
    }
    giveUp()
    const { words } = topic ?? open('')
    for (const word of pairs) {
      const line = `${word.term} ${word.explanation}`
      if (/\s[-–—]\s/.test(word.term)) skipped.push({ line, why: 'forms' })
      else if (word.term.length > MAX_TERM || word.explanation.length > MAX_EXPLANATION) skipped.push({ line, why: 'long' })
      else if (word.term && word.explanation && !words.some((w) => sameWord(w, word))) words.push(word)
    }
  }
  giveUp()
  return { topics: topics.filter((t) => t.words.length), skipped }
}

/** A copied table as lines with tabs, or null when there's no table in it. Word and Google Docs copy more than the text shows. */
export function tableText(html: string): string | null {
  const page = new DOMParser().parseFromString(html, 'text/html') // runs no scripts and loads nothing
  if (!page.querySelector('tr')) return null
  const flat = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  return [...page.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, tr')]
    .filter((el) => el.matches('tr') || !el.closest('tr'))
    .map((el) => (el.matches('tr') ? [...el.children].map(flat).join('\t') : flat(el)))
    .filter((line) => line.trim())
    .join('\n')
}
