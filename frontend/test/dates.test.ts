import assert from 'node:assert/strict'
import { test } from 'node:test'
import { byUrgency, readableDay, today } from '../src/lib/dates.ts'
import { setLanguage } from '../src/lib/i18n.ts'

setLanguage('en')

test('days are read and written in the local timezone', () => {
  assert.equal(today(new Date(2027, 0, 5, 23, 59)), '2027-01-05')
  assert.equal(readableDay('2027-01-14', new Date(2027, 0, 1)), 'Thursday 14 January')
  assert.equal(readableDay('2027-01-14', new Date(2026, 11, 26)), 'Thursday 14 January 2027')
})

test('lists are ordered by what is needed soonest', () => {
  const days = ['2027-01-01', null, '2027-01-20', '2027-01-09', '2027-01-10']
  const sorted = days.map((dueOn) => ({ dueOn })).sort((a, b) => byUrgency(a, b, '2027-01-10')).map((l) => l.dueOn)
  assert.deepEqual(sorted, ['2027-01-10', '2027-01-20', null, '2027-01-09', '2027-01-01'])
})
