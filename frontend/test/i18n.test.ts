// The app in two languages. A missing translation is already a type error; these are the mistakes types can't see.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { isValidElement, type ReactNode } from 'react'
import { bg } from '../src/lib/bg.ts'
import { comesBack, dayAgo, readableDay, weekday } from '../src/lib/dates.ts'
import { currentLanguage, setLanguage, t, tx, type Text } from '../src/lib/i18n.ts'
import { rankFor } from '../src/lib/rewards.ts'

const src = join(import.meta.dirname, '../src')
const code = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !file.endsWith('bg.ts'))
  .map((file) => ({ file, text: readFileSync(join(src, file), 'utf8') }))

test('a translation has the same blanks to fill in as the English', () => {
  const blanks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
  for (const [en, translated] of Object.entries(bg)) {
    assert.deepEqual(blanks(translated), blanks(en), en)
    assert.ok(translated.trim(), en)
  }
})

test('every translation is still used', () => {
  const all = code.map((c) => c.text).join('\n')
  assert.deepEqual(Object.keys(bg).filter((text) => !all.includes(`'${text}'`)), [])
})

test('no screen has English written straight into it', () => {
  // These two have a page of their own in Bulgarian.
  const screens = code.filter(({ file }) => file.endsWith('.tsx') && !/^(Legal|Guide)(Bg)?\.tsx$/.test(file))
  const names = /^(Staywords|English|Aa|Open English WordNet|FrequencyWords|CC BY(-SA)? 4\.0|hello@staywords\.app|reluctant|return.*)$/
  const found = screens.flatMap(({ file, text }) => [
    ...[...text.matchAll(/(?<=[\w"'}/])>([^<>{}=;()\n]*[A-Za-z]{2}[^<>{}=;()\n]*)<(?=[/\w])/g)].map((m) => m[1]!.trim()),
    ...[...text.matchAll(/[ (](?:aria-label|title|label|placeholder|legend|alt)="([^"]*[A-Za-z]{2}[^"]*)"/g)].map((m) => m[1]!),
  ].filter((words) => !names.test(words) && words !== 'ABCD-2345').map((words) => `${file}: ${words}`))
  assert.deepEqual(found, [])
})

test('Bulgarian comes first, and texts, dates and numbers follow the language', () => {
  assert.equal(currentLanguage(), 'bg')
  const now = new Date(2027, 0, 1, 12)
  const samples = () => [
    t('Hello, {name}', { name: '{n} $&' }), t('Known|words'), readableDay('2027-01-14', now), weekday('2027-01-14'),
    dayAgo('2027-01-01', now), comesBack(new Date(2027, 0, 4).toISOString(), now), rankFor(0).title,
  ]
  assert.deepEqual(samples(), ['Здравейте, {n} $&', 'Научени', 'четвъртък, 14 януари', 'Ч', 'днес', 'пак след 3 дни', 'Читател'])
  setLanguage('en')
  assert.deepEqual(samples(), ['Hello, {n} $&', 'Known', 'Thursday 14 January', 'T', 'today', 'back in 3 days', 'Reader'])
  setLanguage('bg')
})

test('a sentence can hold a link in the middle', () => {
  const sentence = tx('Ask your teacher for the code, then join from {home}.' satisfies Text, { home: 'X' })
  assert.ok(isValidElement<{ children: ReactNode[] }>(sentence))
  assert.equal(sentence.props.children.join(''), 'Поискайте кода от учителя си и се присъединете от страницата „X“.')
})
