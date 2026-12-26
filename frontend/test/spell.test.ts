import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boxesFor, isFull, readLetters, spelled } from '../src/lib/spell.ts'

const type = (answer: string, text: string) => {
  const boxes = boxesFor(answer)
  const letters = readLetters(text, boxes)
  return { word: spelled(letters, boxes), full: isFull(letters, boxes) }
}

test('the first letter is given and the rest is typed', () => {
  assert.deepEqual(type('journey', 'ourney'), { word: 'journey', full: true })
  assert.deepEqual(type('journey', 'our'), { word: 'jour', full: false })
  assert.deepEqual(type('journey', 'ourneyyy'), { word: 'journey', full: true })
})

test('typing the first letter as well does no harm', () => {
  assert.equal(type('journey', 'journey').word, 'journey')
  assert.equal(type('English', 'english').word, 'English')
  assert.equal(type('eerie', 'erie').word, 'eerie') // here the second letter really is the same
})

test('spaces, hyphens and apostrophes are filled in', () => {
  assert.deepEqual(type('off the beaten track', 'ff the beaten track'), { word: 'off the beaten track', full: true })
  assert.deepEqual(type('well-known', 'ellknown'), { word: 'well-known', full: true })
  assert.deepEqual(type('o’clock', 'clock'), { word: 'o’clock', full: true })
})

test('mistakes are kept, and accents count as one letter', () => {
  assert.equal(type('journey', 'oruney').word, 'joruney')
  assert.deepEqual(type('cafe\u0301', 'afe'), { word: 'cafe', full: true })
  assert.deepEqual(type('a', ''), { word: 'a', full: true })
})
