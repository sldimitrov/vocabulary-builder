import { t, type Text } from './i18n.ts'

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const POS: Record<string, Text> = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb' }

/** Levels are estimated from how common a word is, not taken from an official list. */
export const levelName = (level: number | null) => (level ? LEVELS[level - 1] : t('Rare'))
export const posName = (pos: string) => (POS[pos] ? t(POS[pos]) : '')
export const wordCount = (n: number) => (n === 1 ? t('1 word') : t('{n} words', { n }))

/** What was typed into OwnWordFields. */
export function readOwnWord(form: HTMLFormElement) {
  const data = new FormData(form)
  const text = (name: string) => String(data.get(name)).trim()
  return { term: text('term'), explanation: text('explanation'), example: text('example') || null }
}
