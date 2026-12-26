import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createApp } from '../server/app.ts';
import { openFixture } from './fixture.ts';

const fixture = openFixture();
after(() => fixture.close());
const app = createApp(fixture.db, { clientIp: (c) => c.req.header('x-test-ip') ?? '' });
const PASSWORD = 'correct horse';
let clients = 0;

/** A separate browser: its own address and its own cookie. */
function client() {
  const ip = String(++clients);
  let cookie = '';
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(`/api/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-test-ip': ip, cookie, ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0]!;
    return { status: res.status, data: (await res.json()) as any, setCookie: set };
  };
}
async function newUser(learning = 'en') {
  const call = client();
  const username = `player${clients}`;
  assert.equal((await call('POST', 'register', { username, password: PASSWORD, learning, native: 'es' })).status, 200);
  return { call, username };
}

test('accounts: register, duplicate, sign in, sign out', async () => {
  const { call, username } = await newUser();
  assert.equal((await call('GET', 'me')).data.username, username);
  assert.equal((await client()('POST', 'register', { username: username.toUpperCase(), password: PASSWORD, learning: 'en' })).status, 409);
  assert.equal((await client()('POST', 'login', { username, password: 'wrong password' })).status, 401);
  const other = client();
  const login = await other('POST', 'login', { username, password: PASSWORD });
  assert.match(login.setCookie!, /HttpOnly/i);
  assert.match(login.setCookie!, /SameSite=Lax/i);
  assert.equal((await other('GET', 'me')).status, 200);
  await other('POST', 'logout', {});
  assert.equal((await other('GET', 'me')).status, 401);
  assert.equal((await call('GET', 'me')).status, 200, 'other sessions stay signed in');
});

test('passwords and session tokens are not stored in the clear', async () => {
  const call = client();
  const { setCookie } = await call('POST', 'register', { username: 'secretive', password: PASSWORD, learning: 'en' });
  const token = setCookie!.split(';')[0]!.split('=')[1]!;
  const dump = JSON.stringify([fixture.db.all('SELECT * FROM users'), fixture.db.all('SELECT * FROM sessions')]);
  assert.ok(token.length > 30 && !dump.includes(token));
  assert.ok(!dump.includes(PASSWORD));
});

test('bad input is refused', async () => {
  const anon = client();
  assert.equal((await anon('GET', 'dictionary')).status, 401);
  assert.equal((await anon('POST', 'register', { username: 'a b', password: PASSWORD, learning: 'en' })).status, 400);
  assert.equal((await anon('POST', 'register', { username: 'valid', password: 'short', learning: 'en' })).status, 400);
  assert.equal((await anon('POST', 'register', { username: 'valid', password: PASSWORD, learning: 'xx' })).status, 400);
  const { call } = await newUser();
  assert.equal((await call('POST', 'answer', { wordId: 'en:nope:a', kind: 'word', correct: true })).status, 404);
  assert.equal((await call('POST', 'answer', { wordId: 'en:ugly:a', kind: 'word', correct: 'yes' })).status, 400);
  assert.equal((await call('POST', 'score', { game: 'sprint', score: -5 })).status, 400);
  assert.equal((await call('POST', 'finish', { correct: 9, total: 8 })).status, 400);
  assert.equal((await call('PATCH', 'me', { level: 9 })).status, 400);
  assert.equal((await call('POST', 'quiz', { wordIds: 'x' })).status, 400);
  assert.equal((await call('GET', 'nothing')).status, 404);
});

test('form posts from other sites are refused', async () => {
  const { call } = await newUser();
  assert.equal((await call('POST', 'logout', {}, { 'Content-Type': 'text/plain' })).status, 400);
  assert.equal((await call('GET', 'me')).status, 200);
});

test('repeated wrong passwords are slowed down', async () => {
  const { username } = await newUser();
  const guess = client();
  for (let i = 0; i < 10; i++) assert.equal((await guess('POST', 'login', { username, password: `guess ${i}` })).status, 401);
  assert.equal((await guess('POST', 'login', { username, password: PASSWORD })).status, 429);
});

test('placement sets the level and fills the dictionary', async () => {
  const { call } = await newUser();
  assert.equal((await call('GET', 'me')).data.level, null);
  const words: { id: string; level: number }[] = (await call('GET', 'placement')).data.words;
  const known = words.filter((w) => w.level <= 2).map((w) => w.id);
  const result = await call('POST', 'placement', { shown: words.map((w) => w.id), known });
  assert.equal(result.data.level, 3);
  assert.deepEqual(result.data.unlocked[0], { id: 'words', title: 'Collector', tier: 0, about: '10 words in your dictionary' });
  const me = (await call('GET', 'me')).data;
  assert.equal(me.level, 3);
  assert.equal(me.stats.known, known.length);
  assert.equal(me.stats.due, 0);
});

test('a lesson: learn, quiz, answer, then the word is scheduled', async () => {
  const { call } = await newUser();
  await call('PATCH', 'me', { level: 1 });
  const offered: { id: string }[] = (await call('GET', 'learn')).data;
  assert.equal(offered.length, 15);
  const id = offered[0]!.id;
  await call('PUT', 'card', { wordId: id, status: 'learning' });
  assert.equal((await call('GET', 'me')).data.stats.due, 1);
  assert.equal((await call('GET', 'review')).data.length, 1);
  assert.equal((await call('POST', 'quiz', { wordIds: [id] })).data.length, 2);
  assert.equal((await call('POST', 'answer', { wordId: id, kind: 'word', correct: true })).data.xp, 10);
  const { stats } = (await call('GET', 'me')).data;
  assert.deepEqual([stats.due, stats.learning, stats.xpToday, stats.streak], [0, 1, 10, 1]);
  assert.ok(!(await call('GET', 'learn')).data.some((w: { id: string }) => w.id === id), 'met words are not offered again');
});

test('dictionary: add, find, mark known, remove', async () => {
  const { call } = await newUser();
  const wordId = 'en:beautiful:a';
  assert.equal((await call('GET', 'search?q=beau')).data[0].status, null);
  await call('PUT', 'card', { wordId, status: 'learning' });
  assert.equal((await call('GET', 'search?q=beau')).data[0].status, 'learning');
  await call('PUT', 'card', { wordId, status: 'known' });
  assert.equal((await call('GET', 'dictionary?status=learning')).data.total, 0);
  assert.equal((await call('GET', 'dictionary?q=BEAU&status=known')).data.words[0].mastery, 1);
  const word = (await call('GET', `word?id=${wordId}`)).data;
  assert.equal(word.senses[0].translations.length, 2);
  assert.equal(word.senses[0].similar[0].lemma, 'gorgeous');
  await call('DELETE', 'card', { wordId });
  assert.equal((await call('GET', 'dictionary')).data.total, 0);
});

test('people cannot see or change each other’s words', async () => {
  const a = await newUser();
  const b = await newUser();
  await a.call('PUT', 'card', { wordId: 'en:ugly:a', status: 'known' });
  await b.call('DELETE', 'card', { wordId: 'en:ugly:a' });
  assert.equal((await b.call('GET', 'dictionary')).data.total, 0);
  assert.equal((await a.call('GET', 'dictionary')).data.total, 1);
});

test('each language keeps its own level and dictionary', async () => {
  const { call } = await newUser();
  await call('PATCH', 'me', { level: 4 });
  await call('PUT', 'card', { wordId: 'en:ugly:a', status: 'known' });
  await call('PATCH', 'me', { learning: 'es' });
  const spanish = (await call('GET', 'me')).data;
  assert.deepEqual([spanish.level, spanish.stats.words], [null, 0]);
  await call('PATCH', 'me', { learning: 'en' });
  assert.equal((await call('GET', 'me')).data.level, 4);
});

test('games return playable rounds and keep the best score', async () => {
  const { call } = await newUser();
  await call('PATCH', 'me', { level: 2 });
  assert.ok((await call('GET', 'games/sprint')).data.length > 10);
  assert.equal((await call('GET', 'games/match')).data.length, 6);
  assert.equal((await call('GET', 'games/spelling')).data.length, 8);
  assert.equal((await call('POST', 'score', { game: 'sprint', score: 250 })).data.previousBest, null);
  assert.equal((await call('POST', 'score', { game: 'sprint', score: 90 })).data.previousBest, 250);
  assert.equal((await call('GET', 'me')).data.stats.best.sprint, 250);
  const sprint = (await call('GET', 'badges')).data.find((b: { id: string }) => b.id === 'sprint');
  assert.deepEqual([sprint.tier, sprint.value], [0, 250]);
});

test('badges climb tiers, are announced once, and keep secrets', async () => {
  const { call } = await newUser();
  await call('PATCH', 'me', { level: 1 });
  const answer = async (correct: boolean) => (await call('POST', 'answer', { wordId: 'en:ugly:a', kind: 'word', correct })).data;
  const seen: string[] = [];
  for (let i = 0; i < 21; i++) seen.push(...(await answer(i !== 10)).unlocked.map((u: { id: string; tier: number }) => `${u.id}:${u.tier}`));
  const combos = seen.filter((s) => s.startsWith('combo'));
  assert.deepEqual(combos, ['combo:0'], 'ten, a miss, then ten more is one tier only');
  for (let i = 0; i < 10; i++) seen.push(...(await answer(true)).unlocked.map((u: { id: string; tier: number }) => `${u.id}:${u.tier}`));
  assert.ok(seen.includes('combo:1'));
  assert.equal(new Set(seen).size, seen.length);
  const jump = (await call('POST', 'score', { game: 'sprint', score: 650 })).data.unlocked.filter((u: { id: string }) => u.id === 'sprint');
  assert.deepEqual(jump.map((u: { tier: number }) => u.tier), [2], 'a big jump announces only the best tier');
  const badges = (await call('GET', 'badges', undefined, { 'x-timezone': 'UTC' })).data;
  const hidden = badges.filter((b: { hidden: boolean }) => b.hidden);
  assert.ok(hidden.length >= 1 && !JSON.stringify(hidden).includes('midnight'));
});

test('opening the app pays out badges earned before they existed', async () => {
  const { call } = await newUser();
  await call('POST', 'score', { game: 'match', score: 260 });
  fixture.db.run('DELETE FROM achievements');
  const { data } = await call('POST', 'settle');
  assert.deepEqual(data.unlocked.map((u: { id: string; tier: number }) => [u.id, u.tier]), [['match', 2]]);
  assert.equal(data.xp, 0);
  assert.deepEqual((await call('POST', 'settle')).data.unlocked, []);
});

test('XP raises your rank', async () => {
  const { call } = await newUser();
  await call('PATCH', 'me', { level: 1 });
  let rankUp = null;
  for (let i = 0; i < 15 && !rankUp; i++) rankUp = (await call('POST', 'answer', { wordId: 'en:ugly:a', kind: 'word', correct: true })).data.rankUp;
  assert.equal(rankUp.title, 'Note-taker');
  assert.equal((await call('GET', 'me')).data.stats.rank.number, 2);
});

test('daily quests pay once each, plus a bonus for all three', async () => {
  const { call } = await newUser();
  await call('PATCH', 'me', { level: 1 });
  const paid: { title: string; xp: number }[] = [];
  const track = async (...args: Parameters<typeof call>) => paid.push(...(await call(...args)).data.quests);
  // Enough of everything to finish any quest, twice over.
  for (let round = 0; round < 2; round++) {
    const words: { id: string }[] = (await call('GET', 'learn')).data;
    for (const w of words.slice(0, 5)) await track('PUT', 'card', { wordId: w.id, status: 'learning' });
    for (const kind of ['spelling', 'synonym']) for (let i = 0; i < 15; i++) await track('POST', 'answer', { wordId: 'en:ugly:a', kind, correct: true });
    await track('POST', 'finish', { correct: 8, total: 8 });
    await track('POST', 'score', { game: 'sprint', score: 500 });
    for (let i = 0; i < 2; i++) await track('POST', 'score', { game: 'match', score: 260, clean: true });
  }
  assert.deepEqual(paid.map((q) => q.xp), [30, 30, 30, 60]);
  const { stats } = (await call('GET', 'me')).data;
  assert.ok(stats.quests.length === 3 && stats.quests.every((q: { done: boolean }) => q.done));
  assert.equal(stats.xpToday, 2 * (15 * 15 + 15 * 10) + 150);
});

test('deleting an account needs the password and leaves nothing behind', async () => {
  const { call, username } = await newUser();
  await call('PUT', 'card', { wordId: 'en:ugly:a', status: 'known' });
  const id = fixture.db.get<{ id: number }>('SELECT id FROM users WHERE username = ?', username)!.id;
  assert.equal((await call('POST', 'delete-account', { password: 'not it at all' })).status, 401);
  assert.equal((await call('POST', 'delete-account', { password: PASSWORD })).status, 200);
  for (const table of ['sessions', 'cards', 'activity', 'achievements', 'counters']) {
    assert.equal(fixture.db.all(`SELECT * FROM ${table} WHERE user_id = ?`, id).length, 0, table);
  }
});
