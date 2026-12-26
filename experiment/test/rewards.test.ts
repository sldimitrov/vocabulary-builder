import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hourIn } from '../server/progress.ts';
import { BADGES, MATERIALS, describe, questsFor, rankFor } from '../server/rewards.ts';

test('ranks climb with XP and stop at the top', () => {
  assert.deepEqual(rankFor(0), { number: 1, title: 'Reader', from: 0, to: 150 });
  assert.equal(rankFor(149).number, 1);
  assert.equal(rankFor(150).number, 2);
  assert.equal(rankFor(1_000_000).to, null);
});

test('badge targets rise, one per material', () => {
  assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
  for (const { id, targets, secret } of BADGES) {
    assert.deepEqual(targets, [...new Set(targets)].toSorted((a, b) => a - b), id);
    assert.equal(targets.length, secret ? 1 : MATERIALS.length, id);
  }
});

test('badge text handles one and many', () => {
  const goal = BADGES.find((b) => b.id === 'goal')!;
  assert.equal(describe(goal, 0), 'Daily goal reached on 1 day');
  assert.equal(describe(goal, 1), 'Daily goal reached on 7 days');
});

test('quests stay put all day, use different modes, and change over time', () => {
  const sets = new Set<string>();
  for (let day = 1; day <= 28; day++) {
    const date = `2026-02-${String(day).padStart(2, '0')}`;
    const quests = questsFor(7, date);
    assert.equal(new Set(quests.map((q) => q.path)).size, 3);
    assert.deepEqual(questsFor(7, date), quests);
    sets.add(quests.map((q) => q.id).toSorted().join());
  }
  assert.ok(sets.size > 10, `only ${sets.size} different days in a month`);
});

test('hours follow the player timezone', () => {
  const at = Date.UTC(2026, 0, 1, 23, 30);
  assert.equal(hourIn('Europe/Paris', at), 0);
  assert.equal(hourIn('UTC', at), 23);
  assert.equal(hourIn('Not/AZone', at), 23);
});
