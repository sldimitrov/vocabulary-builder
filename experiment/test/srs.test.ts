import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayIn, streakLength } from '../server/progress.ts';
import { KNOWN_AFTER_DAYS, knownSchedule, mastery, newSchedule, review } from '../server/srs.ts';

const HOUR = 3_600_000;

test('a word answered correctly each time it is due becomes known', () => {
  let card = newSchedule(0);
  const gaps: number[] = [];
  while (card.status === 'learning') {
    card = review(card, true, card.due_at);
    gaps.push(card.interval_days);
    assert.ok(gaps.length < 10, 'never became known');
  }
  assert.deepEqual(gaps.slice(0, 2), [1, 3]);
  assert.ok(gaps.at(-1)! >= KNOWN_AFTER_DAYS);
  assert.deepEqual(gaps, gaps.toSorted((a, b) => a - b));
});

test('practising early does not push a word further away', () => {
  const card = review(newSchedule(0), true, 0);
  assert.deepEqual(review(card, true, 1000), card);
});

test('a miss brings a known word back within the hour', () => {
  const card = review(knownSchedule(0), false, 5000);
  assert.equal(card.status, 'learning');
  assert.equal(card.lapses, 1);
  assert.ok(card.due_at - 5000 <= HOUR);
});

test('ease never drops below its floor', () => {
  let card = newSchedule(0);
  for (let i = 0; i < 30; i++) card = review(card, false, i);
  assert.equal(card.ease, 1.3);
});

test('mastery runs from 0 to 1', () => {
  assert.equal(mastery(0), 0);
  assert.equal(mastery(KNOWN_AFTER_DAYS), 1);
  assert.equal(mastery(300), 1);
});

test('streaks count back from today, or yesterday if today is still open', () => {
  const days = new Set(['2026-02-27', '2026-02-28', '2026-03-01']);
  assert.equal(streakLength(days, '2026-03-01'), 3);
  assert.equal(streakLength(days, '2026-03-02'), 3);
  assert.equal(streakLength(days, '2026-03-03'), 0);
});

test('days follow the player timezone and survive a bad one', () => {
  const at = Date.UTC(2026, 0, 1, 23, 30);
  assert.equal(dayIn('Europe/Paris', at), '2026-01-02');
  assert.equal(dayIn('America/New_York', at), '2026-01-01');
  assert.equal(dayIn('Not/AZone', at), '2026-01-01');
});
