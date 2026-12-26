import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { Accounts, AttemptLimiter, type User } from './auth.ts';
import type { Db } from './db.ts';
import { LANGUAGES, fold, isLang } from './languages.ts';
import { Lexicon, unique, type Word } from './lexicon.ts';
import { Progress, dayIn, hourIn, type Game } from './progress.ts';
import { QuestionBuilder, shuffle, type Question, type QuestionKind } from './questions.ts';
import { mastery } from './srs.ts';

type Env = { Variables: { user: User; today: string; hour: number } };
type Json = Record<string, unknown>;

const COOKIE = 'session';
const KINDS = new Set<unknown>(['meaning', 'word', 'synonym', 'antonym', 'gap', 'translation', 'spelling', 'match']);
const GAMES = new Set<unknown>(['sprint', 'match', 'spelling']);
const PLACEMENT_PER_LEVEL = 8;

const bad = (message: string, status: 400 | 401 | 404 | 409 | 429 = 400) => new HTTPException(status, { message });

async function body(c: Context): Promise<Json> {
  const value: unknown = await c.req.json().catch(() => null);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad('Expected a JSON object');
  return value as Json;
}

function wordIds(value: unknown, max: number): string[] {
  if (!Array.isArray(value) || value.length > max || !value.every((v) => typeof v === 'string')) throw bad('Invalid word list');
  return [...new Set(value as string[])];
}

export function createApp(db: Db, options: { secureCookies?: boolean; clientIp?: (c: Context) => string } = {}) {
  const lexicon = new Lexicon(db);
  const accounts = new Accounts(db);
  const progress = new Progress(db);
  const limiter = new AttemptLimiter();
  const app = new Hono<Env>();

  app.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    console.error(error);
    return c.json({ error: 'Something went wrong on the server' }, 500);
  });

  // Other sites can't send JSON here without a CORS preflight, which we never approve.
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET' && !c.req.header('content-type')?.startsWith('application/json')) {
      throw bad('Send JSON');
    }
    if (Number(c.req.header('content-length') ?? 0) > 100_000) throw bad('Request too large');
    c.header('Cache-Control', 'no-store');
    await next();
  });

  // --- Accounts -----------------------------------------------------------

  const signIn = (c: Context, userId: number) => {
    const { token, maxAge } = accounts.startSession(userId);
    setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge, secure: options.secureCookies ?? false });
    return c.json({ ok: true });
  };
  const credentials = (input: Json) => {
    const { username, password } = input;
    if (typeof username !== 'string' || typeof password !== 'string' || password.length > 200) throw bad('Enter a username and password');
    return { username: username.trim().normalize('NFKC'), password };
  };

  app.get('/api/languages', (c) =>
    c.json(Object.entries(LANGUAGES).map(([code, { name, speech }]) => ({ code, name, speech }))),
  );

  app.post('/api/register', async (c) => {
    const input = await body(c);
    const { username, password } = credentials(input);
    if (!/^[\p{L}\p{N}_.-]{3,24}$/u.test(username)) throw bad('Usernames are 3 to 24 letters, numbers, dots, dashes or underscores');
    if (password.length < 8) throw bad('Use at least 8 characters for your password');
    if (!isLang(input.learning)) throw bad('Choose a language to learn');
    const native = isLang(input.native) ? input.native : null;
    const key = `register:${options.clientIp?.(c) ?? ''}`;
    if (limiter.blocked(key)) throw bad('Too many new accounts from here. Try again in 15 minutes.', 429);
    limiter.fail(key);
    const id = await accounts.register(username, password, input.learning, native);
    if (id === null) throw bad('That username is taken', 409);
    return signIn(c, id);
  });

  app.post('/api/login', async (c) => {
    const { username, password } = credentials(await body(c));
    const key = `login:${options.clientIp?.(c) ?? ''}:${username.toLowerCase()}`;
    if (limiter.blocked(key)) throw bad('Too many attempts. Try again in 15 minutes.', 429);
    const id = await accounts.login(username, password);
    if (id === null) {
      limiter.fail(key);
      throw bad('Wrong username or password', 401);
    }
    limiter.clear(key);
    return signIn(c, id);
  });

  app.post('/api/logout', (c) => {
    const token = getCookie(c, COOKIE);
    if (token) accounts.endSession(token);
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  // --- Everything below needs an account ----------------------------------

  app.use('/api/*', async (c, next) => {
    const token = getCookie(c, COOKIE);
    const user = token ? accounts.userFor(token) : undefined;
    if (!user) throw bad('Sign in first', 401);
    c.set('user', user);
    c.set('today', dayIn(c.req.header('x-timezone'), Date.now()));
    c.set('hour', hourIn(c.req.header('x-timezone'), Date.now()));
    await next();
  });

  const levelOf = (user: User) => user.level ?? 1;
  const builder = (user: User) => new QuestionBuilder(lexicon, user.native_lang);
  const findWord = (id: unknown): Word => {
    const word = typeof id === 'string' ? lexicon.word(id) : undefined;
    if (!word) throw bad('Unknown word', 404);
    return word;
  };
  /** Own words mixed with words around the user's level, for games. */
  const gameWords = (user: User, own: number, other: number) =>
    shuffle(unique([
      ...shuffle(lexicon.ownWords(user.id, user.learning_lang, 200)).slice(0, own),
      ...lexicon.randomWords(user.learning_lang, Math.max(1, levelOf(user) - 1), Math.min(6, levelOf(user) + 1), other),
    ]));

  app.get('/api/me', (c) => {
    const user = c.get('user');
    return c.json({
      username: user.username, native: user.native_lang, learning: user.learning_lang, level: user.level, dailyGoal: user.daily_goal,
      stats: progress.stats(user, c.get('today')),
    });
  });

  app.patch('/api/me', async (c) => {
    const user = c.get('user');
    const input = await body(c);
    const learning = input.learning ?? user.learning_lang;
    const native = input.native === undefined ? user.native_lang : input.native;
    const goal = input.dailyGoal ?? user.daily_goal;
    if (!isLang(learning) || (native !== null && !isLang(native))) throw bad('Unknown language');
    if (typeof goal !== 'number' || !Number.isInteger(goal) || goal < 10 || goal > 1000) throw bad('Daily goal must be 10 to 1000 XP');
    if (input.level !== undefined && ![1, 2, 3, 4, 5, 6].includes(input.level as number)) throw bad('Unknown level');
    db.transaction(() => {
      db.run('UPDATE users SET learning_lang = ?, native_lang = ?, daily_goal = ? WHERE id = ?', learning, native, goal, user.id);
      if (input.level !== undefined) setLevel(user.id, learning, input.level as number);
    });
    return c.json({ ok: true });
  });

  const setLevel = (userId: number, lang: string, level: number) =>
    db.run('INSERT INTO user_levels VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET level = excluded.level', userId, lang, level);

  app.post('/api/delete-account', async (c) => {
    const user = c.get('user');
    const { password } = await body(c);
    if (typeof password !== 'string' || (await accounts.login(user.username, password)) !== user.id) throw bad('Wrong password', 401);
    accounts.delete(user.id);
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  // Called when the app opens: pays out anything already earned, such as a badge added in an update.
  app.post('/api/settle', (c) => c.json(progress.act(c.get('user'), c.get('today'), () => {})));
  app.get('/api/badges', (c) => c.json(progress.badges(c.get('user'), c.get('today'))));

  // --- Placement ----------------------------------------------------------

  app.get('/api/placement', (c) => {
    const lang = c.get('user').learning_lang;
    const words = [1, 2, 3, 4, 5, 6].flatMap((level) =>
      lexicon.randomWords(lang, level, level, PLACEMENT_PER_LEVEL).map(({ id, lemma }) => ({ id, lemma, level })),
    );
    return c.json({ words });
  });

  app.post('/api/placement', async (c) => {
    const user = c.get('user');
    const input = await body(c);
    const shown = wordIds(input.shown, 60).map(findWord).filter((w) => w.lang === user.learning_lang);
    const known = new Set(wordIds(input.known, 60));
    // Climb while most words at a level are familiar; teach from the first level that isn't.
    let level = 1;
    while (level < 6) {
      const at = shown.filter((w) => w.level === level);
      if (!at.length || at.filter((w) => known.has(w.id)).length / at.length < 0.7) break;
      level++;
    }
    const rewards = progress.act(user, c.get('today'), () => {
      setLevel(user.id, user.learning_lang, level);
      for (const w of shown) if (known.has(w.id)) progress.addCard(user.id, w, 'known', c.get('today'));
    });
    return c.json({ level, ...rewards });
  });

  // --- Dictionary ---------------------------------------------------------

  app.get('/api/dictionary', (c) => {
    const user = c.get('user');
    const status = c.req.query('status');
    const q = fold((c.req.query('q') ?? '').trim()).slice(0, 60);
    const sort = c.req.query('sort') === 'recent' ? 'c.added_at DESC, w.folded' : 'w.folded';
    const offset = Math.max(0, Math.trunc(Number(c.req.query('offset')) || 0));
    const filter = `FROM cards c JOIN lex.words w ON w.id = c.word_id JOIN lex.synsets s ON s.id = w.main_synset
      WHERE c.user_id = ? AND c.lang = ? AND (? IS NULL OR c.status = ?) AND instr(w.folded, ?) > 0`;
    const st = status === 'known' || status === 'learning' ? status : null;
    const args = [user.id, user.learning_lang, st, st, q] as const;
    const rows = db.all<{ id: string; lemma: string; pos: string; level: number | null; gloss: string; status: string; interval_days: number; due_at: number }>(
      `SELECT w.id, w.lemma, w.pos, w.level, s.gloss, c.status, c.interval_days, c.due_at ${filter} ORDER BY ${sort} LIMIT 100 OFFSET ?`,
      ...args, offset,
    );
    return c.json({
      total: db.get<{ n: number }>(`SELECT count(*) AS n ${filter}`, ...args)!.n,
      words: rows.map(({ interval_days, due_at, ...w }) => ({ ...w, mastery: mastery(interval_days), dueAt: due_at })),
    });
  });

  app.get('/api/search', (c) => {
    const user = c.get('user');
    const words = lexicon.search(user.learning_lang, (c.req.query('q') ?? '').slice(0, 60), 12);
    return c.json(words.map((w) => ({
      id: w.id, lemma: w.lemma, pos: w.pos, level: w.level, gloss: lexicon.synset(w.main_synset).gloss,
      status: db.get<{ status: string }>('SELECT status FROM cards WHERE user_id = ? AND word_id = ?', user.id, w.id)?.status ?? null,
    })));
  });

  app.get('/api/word', (c) => {
    const user = c.get('user');
    const word = lexicon.detail(findWord(c.req.query('id')).id, user.native_lang)!;
    const card = db.get<{ status: string; interval_days: number; due_at: number }>(
      'SELECT status, interval_days, due_at FROM cards WHERE user_id = ? AND word_id = ?', user.id, word.id,
    );
    return c.json({ ...word, card: card ? { status: card.status, mastery: mastery(card.interval_days), dueAt: card.due_at } : null });
  });

  app.put('/api/card', async (c) => {
    const user = c.get('user');
    const { wordId, status } = await body(c);
    if (status !== 'learning' && status !== 'known') throw bad('Unknown status');
    const word = findWord(wordId);
    return c.json(progress.act(user, c.get('today'), () => progress.addCard(user.id, word, status, c.get('today'))));
  });

  app.delete('/api/card', async (c) => {
    progress.removeCard(c.get('user').id, findWord((await body(c)).wordId).id);
    return c.json({ ok: true });
  });

  // --- Learning and games -------------------------------------------------

  app.get('/api/learn', (c) => {
    const user = c.get('user');
    // A few spares, so skipping words you know still leaves a full lesson.
    const words = lexicon.newWords(user.id, user.learning_lang, levelOf(user), 15);
    return c.json(words.map((w) => lexicon.detail(w.id, user.native_lang)));
  });

  app.post('/api/quiz', async (c) => {
    const user = c.get('user');
    const build = builder(user);
    const rounds = wordIds((await body(c)).wordIds, 20).map((id) => build.mixed(findWord(id), 2));
    // Every word once, then every word again a different way.
    return c.json([0, 1].flatMap((round) => shuffle(rounds.flatMap((r) => r[round] ?? []))));
  });

  app.get('/api/review', (c) => {
    const user = c.get('user');
    const build = builder(user);
    return c.json(lexicon.ownWords(user.id, user.learning_lang, 15, Date.now()).flatMap((w) => build.mixed(w, 1)));
  });

  const questions = (words: Word[], build: QuestionBuilder, kind: QuestionKind, max: number) => {
    const out: Question[] = [];
    for (const word of words) {
      if (out.length === max) break;
      const question = build.build(word, kind);
      if (question) out.push(question);
    }
    return out;
  };

  app.get('/api/games/sprint', (c) => {
    const user = c.get('user');
    return c.json(questions(gameWords(user, 40, 160), builder(user), 'synonym', 50));
  });

  app.get('/api/games/match', (c) => {
    const user = c.get('user');
    return c.json(builder(user).pairs(gameWords(user, 20, 80), 6));
  });

  app.get('/api/games/spelling', (c) => {
    const user = c.get('user');
    const own = shuffle(lexicon.ownWords(user.id, user.learning_lang, 40));
    const words = own.length >= 8 ? own : unique([...own, ...gameWords(user, 0, 20)]);
    return c.json(questions(words, builder(user), 'spelling', 8));
  });

  app.post('/api/answer', async (c) => {
    const user = c.get('user');
    const { wordId, kind, correct } = await body(c);
    if (!KINDS.has(kind) || typeof correct !== 'boolean') throw bad('Invalid answer');
    const { id } = findWord(wordId);
    return c.json(progress.act(user, c.get('today'), () =>
      progress.recordAnswer(user, id, kind as QuestionKind | 'match', correct, c.get('today'), c.get('hour')),
    ));
  });

  app.post('/api/finish', async (c) => {
    const user = c.get('user');
    const { correct, total } = await body(c);
    if (!Number.isInteger(correct) || !Number.isInteger(total) || (correct as number) < 0 || (total as number) > 100 || (correct as number) > (total as number)) {
      throw bad('Invalid result');
    }
    return c.json(progress.act(user, c.get('today'), () => progress.finishRound(user.id, correct as number, total as number, c.get('today'))));
  });

  app.post('/api/score', async (c) => {
    const user = c.get('user');
    const { game, score, clean } = await body(c);
    if (!GAMES.has(game) || typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 100_000) throw bad('Invalid score');
    let previousBest: number | null = null;
    const rewards = progress.act(user, c.get('today'), () => {
      previousBest = progress.recordScore(user, game as Game, score, clean === true, c.get('today'));
    });
    return c.json({ previousBest, ...rewards });
  });

  app.all('/api/*', () => {
    throw bad('Not found', 404);
  });

  return app;
}
