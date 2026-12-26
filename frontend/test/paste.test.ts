// Reading word tables that teachers paste.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readPaste } from '../src/lib/paste.ts'

const short = (text: string) => readPaste(text).topics.map((t) => [t.title, ...t.words.map((w) => `${w.term}=${w.explanation}`)])
const weather = [['Weather', 'rain=дъжд', 'living room=дневна / хол'], ['Colours', 'red=червен']]

test('a PDF: titles, header rows, several pairs on a line, and the notes around them', () => {
  const { topics, skipped } = readPaste(`A1 ENGLISH VOCABULARY LIST
Основна лексика – English → Bulgarian
A1 учащи
Greetings
English Български
hello здравейте / здравей
I understand. Разбирам. I don't know. Не знам. How are you? Как си? / Как сте?
T-shirt тениска
café кафене
hello здравейте / здравей
Irregular verbs
English Български
go – went отивам – отидох
Общо: 617.`)
  assert.deepEqual(topics, [{ title: 'Greetings', words: [
    { term: 'hello', explanation: 'здравейте / здравей' },
    { term: 'I understand.', explanation: 'Разбирам.' },
    { term: "I don't know.", explanation: 'Не знам.' },
    { term: 'How are you?', explanation: 'Как си? / Как сте?' },
    { term: 'T-shirt', explanation: 'тениска' },
    { term: 'café', explanation: 'кафене' },
  ] }])
  assert.deepEqual(skipped.map((s) => s.why), ['forms', 'unread'])
})

test('the same table copied in other ways', () => {
  assert.deepEqual(short('Weather\nEnglish\tБългарски\nrain\tдъжд\nliving room\tдневна / хол\n\nColours\nEnglish\tБългарски\nred\tчервен'), weather, 'tabs')
  assert.deepEqual(short('Weather\r\n1\train\tдъжд\r\n2\tliving room\tдневна / хол\r\nColours\r\n3\tred\tчервен'), weather, 'numbered, no header')
  assert.deepEqual(short('Weather\n1. rain - дъжд\n2. living room – дневна / хол\nColours:\n• red = червен').map((t) => t.slice(1)), weather.map((t) => t.slice(1)), 'dashes')
  assert.deepEqual(short('Weather\nдъжд\train\nдневна / хол\tliving room\nColours\nчервен\tred'), weather, 'Bulgarian first')
  assert.deepEqual(short('Weather\nEnglish\nБългарски\nrain\nдъжд\nliving room\nдневна / хол\nColours\nEnglish\nБългарски\nred\nчервен'), weather, 'a line for each cell')
})

test('English explanations work too', () => {
  assert.deepEqual(short('Unit 4\nabroad - in another country\nwell-known - famous\ndelay: when something is late'),
    [['Unit 4', 'abroad=in another country', 'well-known=famous', 'delay=when something is late']])
})

test('columns that come one after the other are refused, not paired wrongly', () => {
  assert.deepEqual(readPaste('rain\nsnow\nдъжд\nсняг').topics, [])
  assert.deepEqual(readPaste('rain\nsnow\nwind\nдъжд\nсняг\nвятър').topics, [])
  assert.deepEqual(readPaste('Just a sentence.').topics, [])
  assert.deepEqual(readPaste('  \n ').topics, [])
})

test('a topic that goes on later is one list, and words that are too long are left out', () => {
  assert.deepEqual(short('A\nEnglish\tBulgarian\nrain\tдъжд\nB\nEnglish\tBulgarian\nred\tчервен\nA\nEnglish\tBulgarian\nsnow\tсняг'), [['A', 'rain=дъжд', 'snow=сняг'], ['B', 'red=червен']])
  assert.deepEqual(readPaste(`rain\tдъжд\n${'x'.repeat(81)}\tдълго`).skipped.map((s) => s.why), ['long'])
})
