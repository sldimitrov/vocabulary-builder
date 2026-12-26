import { createHash, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { Db } from './db.ts';
import type { Lang } from './languages.ts';

export type User = {
  id: number; username: string; native_lang: Lang | null; learning_lang: Lang; daily_goal: number; level: number | null;
};

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const SCRYPT: ScryptOptions = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, 32, SCRYPT, (error, key) => (error ? reject(error) : resolve(key))),
  );

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}:${(await derive(password, salt)).toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(':').map((part) => Buffer.from(part, 'base64'));
  return timingSafeEqual(await derive(password, salt!), key!);
}

// Compared against when a username doesn't exist, so both cases take the same time.
const DUMMY_HASH = `${randomBytes(16).toString('base64')}:${randomBytes(32).toString('base64')}`;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export class Accounts {
  readonly #db: Db;
  constructor(db: Db) {
    this.#db = db;
  }

  /** Returns the new user's id, or null if the name is taken. */
  async register(username: string, password: string, learning: Lang, native: Lang | null): Promise<number | null> {
    const hash = await hashPassword(password);
    const result = this.#db.run(
      `INSERT INTO users (username, password_hash, learning_lang, native_lang, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (username) DO NOTHING`,
      username, hash, learning, native, Date.now(),
    );
    return result.changes ? Number(result.lastInsertRowid) : null;
  }

  async login(username: string, password: string): Promise<number | null> {
    const row = this.#db.get<{ id: number; password_hash: string }>('SELECT id, password_hash FROM users WHERE username = ?', username);
    const ok = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
    return row && ok ? row.id : null;
  }

  startSession(userId: number): { token: string; maxAge: number } {
    const token = randomBytes(32).toString('base64url');
    this.#db.run('DELETE FROM sessions WHERE expires_at < ?', Date.now());
    this.#db.run('INSERT INTO sessions VALUES (?, ?, ?)', hashToken(token), userId, Date.now() + SESSION_MS);
    return { token, maxAge: SESSION_MS / 1000 };
  }

  endSession(token: string) {
    this.#db.run('DELETE FROM sessions WHERE token_hash = ?', hashToken(token));
  }

  userFor(token: string): User | undefined {
    return this.#db.get<User>(
      `SELECT u.id, u.username, u.native_lang, u.learning_lang, u.daily_goal, l.level
       FROM sessions s JOIN users u ON u.id = s.user_id
       LEFT JOIN user_levels l ON l.user_id = u.id AND l.lang = u.learning_lang
       WHERE s.token_hash = ? AND s.expires_at > ?`,
      hashToken(token), Date.now(),
    );
  }

  delete(userId: number) {
    this.#db.run('DELETE FROM users WHERE id = ?', userId);
  }
}

/** Slows down password guessing. In memory: it resets when the server restarts. */
export class AttemptLimiter {
  #failures = new Map<string, { count: number; resetAt: number }>();
  readonly #max: number;
  readonly #windowMs: number;
  constructor(max = 10, windowMs = 15 * 60_000) {
    this.#max = max;
    this.#windowMs = windowMs;
  }
  blocked(key: string): boolean {
    const entry = this.#failures.get(key);
    return !!entry && entry.resetAt > Date.now() && entry.count >= this.#max;
  }
  fail(key: string) {
    const now = Date.now();
    if (this.#failures.size > 10_000) for (const [k, v] of this.#failures) if (v.resetAt <= now) this.#failures.delete(k);
    const entry = this.#failures.get(key);
    if (entry && entry.resetAt > now) entry.count++;
    else this.#failures.set(key, { count: 1, resetAt: now + this.#windowMs });
  }
  clear(key: string) {
    this.#failures.delete(key);
  }
}
