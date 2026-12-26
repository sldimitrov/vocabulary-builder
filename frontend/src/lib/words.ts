export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const POS: Record<string, string> = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb' }

/** Levels are estimated from how common a word is, not taken from an official list. */
export const levelName = (level: number | null) => (level ? LEVELS[level - 1] : 'Rare')
export const posName = (pos: string) => POS[pos] ?? ''
export const wordCount = (n: number) => (n === 1 ? '1 word' : `${n} words`)

/** What was typed into OwnWordFields. */
export function readOwnWord(form: HTMLFormElement) {
  const data = new FormData(form)
  const text = (name: string) => String(data.get(name)).trim()
  return { term: text('term'), explanation: text('explanation'), example: text('example') || null }
}
