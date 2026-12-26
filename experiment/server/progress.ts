import type { User } from './auth.ts';
import type { Db } from './db.ts';
import type { Word } from './lexicon.ts';
import type { QuestionKind } from './questions.ts';
import {
  ALL_QUESTS_XP, BADGES, QUEST_XP, describe, questsFor, rankFor,
  type BadgeId, type Counter, type Rewards, type Unlocked,
} from './rewards.ts';
import { KNOWN_AFTER_DAYS, knownSchedule, newSchedule, review, type Schedule } from './srs.ts';

export type Game = 'sprint' | 'match' | 'spelling';
/** Current length of the player's run of right answers. Kept outside any day, unlike other counters. */
const RUN = { day: '', key: 'run' };

export function dayIn(timezone: string | undefined, at: number): string {
  const format = (timeZone: string) =>
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  try {
    return format(timezone || 'UTC');
  } catch {
    return format('UTC');
  }
}

export function hourIn(timezone: string | undefined, at: number): number {
  const format = (timeZone: string) =>
    Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(at));
  try {
    return format(timezone || 'UTC');
  } catch {
    return format('UTC');
  }
}

export function previousDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/** Days in a row ending today, or yesterday if today hasn't been played yet. */
export function streakLength(activeDays: Set<string>, today: string): number {
  let day = activeDays.has(today) ? today : previousDay(today);
  let length = 0;
  while (activeDays.has(day)) {
    length++;
    day = previousDay(day);
  }
  return length;
}

export class Progress {
  readonly #db: Db;
  constructor(db: Db) {
    this.#db = db;
  }

  // --- Counters: small per-day tallies that quests and badges are measured by ---

  #bump(userId: number, day: string, key: Counter, by = 1) {
    this.#db.run(
      `INSERT INTO counters VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET value = value + excluded.value`,
      userId, day, key, by,
    );
  }
  #raise(userId: number, day: string, key: Counter, to: number) {
    this.#db.run(
      `INSERT INTO counters VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET value = max(value, excluded.value)`,
      userId, day, key, to,
    );
  }
  #today(userId: number, day: string): Map<string, number> {
    const rows = this.#db.all<{ key: string; value: number }>('SELECT key, value FROM counters WHERE user_id = ? AND day = ?', userId, day);
    return new Map(rows.map((r) => [r.key, r.value]));
  }
  #totalXp(userId: number): number {
    return this.#db.get<{ n: number }>('SELECT coalesce(sum(xp), 0) AS n FROM activity WHERE user_id = ?', userId)!.n;
  }
  #addXp(userId: number, day: string, xp: number) {
    this.#db.run(
      `INSERT INTO activity (user_id, day, xp) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET xp = xp + excluded.xp`,
      userId, day, xp,
    );
  }

  // --- Rewards ---

  /** Runs one player action, then hands out whatever it earned: quests, daily goal, badges, rank. */
  act(user: User, day: string, action: () => void): Rewards {
    return this.#db.transaction(() => {
      const before = this.#totalXp(user.id);
      action();
      const quests = this.#settleQuests(user.id, day);
      this.#settleGoal(user, day);
      const unlocked = this.#settleBadges(user, day);
      const after = this.#totalXp(user.id);
      const rank = rankFor(after);
      return { xp: after - before, quests, unlocked, rankUp: rank.number > rankFor(before).number ? rank : null };
    });
  }

  #settleQuests(userId: number, day: string): Rewards['quests'] {
    const counters = this.#today(userId, day);
    const quests = questsFor(userId, day);
    const isPaid = (id: string) => counters.has(`paid:${id}`);
    const finished: Rewards['quests'] = [];
    const pay = (id: string, title: string, xp: number) => {
      this.#db.run('INSERT INTO counters VALUES (?, ?, ?, 1)', userId, day, `paid:${id}`);
      this.#addXp(userId, day, xp);
      counters.set(`paid:${id}`, 1);
      finished.push({ title, xp });
    };
    for (const quest of quests) {
      if (isPaid(quest.id) || (counters.get(quest.counter) ?? 0) < quest.target) continue;
      pay(quest.id, quest.title, QUEST_XP);
      this.#bump(userId, day, 'quests');
    }
    if (!isPaid('all') && quests.every((q) => isPaid(q.id))) pay('all', 'All of today’s quests', ALL_QUESTS_XP);
    return finished;
  }

  #settleGoal(user: User, day: string) {
    const xp = this.#db.get<{ xp: number }>('SELECT xp FROM activity WHERE user_id = ? AND day = ?', user.id, day)?.xp ?? 0;
    if (xp >= user.daily_goal) this.#raise(user.id, day, 'goal', 1);
  }

  #badgeValues(userId: number, today: string): Record<BadgeId, number> {
    const counters = new Map(
      this.#db
        .all<{ key: Counter; total: number; best: number }>(
          'SELECT key, sum(value) AS total, max(value) AS best FROM counters WHERE user_id = ? GROUP BY key', userId,
        )
        .map((r) => [r.key, r]),
    );
    const total = (key: Counter) => counters.get(key)?.total ?? 0;
    const days = this.#db.all<{ day: string; correct: number }>('SELECT day, correct FROM activity WHERE user_id = ?', userId);
    const best = new Map(
      this.#db
        .all<{ game: Game; best: number }>('SELECT game, max(best) AS best FROM scores WHERE user_id = ? GROUP BY game', userId)
        .map((s) => [s.game, s.best]),
    );
    return {
      words: this.#db.get<{ n: number }>('SELECT count(*) AS n FROM cards WHERE user_id = ?', userId)!.n,
      streak: streakLength(new Set(days.map((d) => d.day)), today),
      correct: days.reduce((sum, d) => sum + d.correct, 0),
      combo: counters.get('combo')?.best ?? 0,
      sprint: best.get('sprint') ?? 0,
      match: best.get('match') ?? 0,
      mastered: total('mastered'), spelling: total('spelling'), perfect: total('perfect'), comeback: total('comeback'),
      goal: total('goal'), quests: total('quests'), night: total('night'), early: total('early'),
    };
  }

  /** Records every newly reached tier, but reports only the best one per badge. */
  #settleBadges(user: User, day: string): Unlocked[] {
    const values = this.#badgeValues(user.id, day);
    return BADGES.flatMap((badge) => {
      let best = -1;
      badge.targets.forEach((target, tier) => {
        if (values[badge.id] < target) return;
        const { changes } = this.#db.run(
          'INSERT INTO achievements VALUES (?, ?, ?) ON CONFLICT DO NOTHING', user.id, `${badge.id}:${tier}`, Date.now(),
        );
        if (changes) best = tier;
      });
      return best < 0 ? [] : [{ id: badge.id, title: badge.title, tier: best, about: describe(badge, best) }];
    });
  }

  badges(user: User, today: string) {
    const values = this.#badgeValues(user.id, today);
    const earned = new Map(
      this.#db.all<{ code: string; unlocked_at: number }>('SELECT code, unlocked_at FROM achievements WHERE user_id = ?', user.id)
        .map((a) => [a.code, a.unlocked_at]),
    );
    return BADGES.map((badge) => {
      const tiers = badge.targets.map((target, tier) => ({
        target, about: describe(badge, tier), earnedAt: earned.get(`${badge.id}:${tier}`) ?? null,
      }));
      const tier = tiers.findLastIndex((t) => t.earnedAt !== null);
      const hidden = badge.secret !== undefined && tier < 0;
      return {
        id: badge.id, tier, value: values[badge.id], hidden,
        title: hidden ? 'Secret' : badge.title,
        tiers: hidden ? tiers.map((t) => ({ ...t, about: badge.secret! })) : tiers,
      };
    });
  }

  quests(userId: number, day: string) {
    const counters = this.#today(userId, day);
    return questsFor(userId, day).map(({ id, title, target, path, counter }) => ({
      id, title, target, path, xp: QUEST_XP,
      value: Math.min(target, counters.get(counter) ?? 0),
      done: counters.has(`paid:${id}`),
    }));
  }

  // --- Player actions. Call these inside act() ---

  addCard(userId: number, word: Word, status: 'learning' | 'known', day: string) {
    const now = Date.now();
    const s = status === 'known' ? knownSchedule(now) : newSchedule(now);
    const isNew = !this.#db.get('SELECT 1 FROM cards WHERE user_id = ? AND word_id = ?', userId, word.id);
    this.#db.run(
      `INSERT INTO cards (user_id, word_id, lang, status, interval_days, ease, lapses, due_at, added_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, word_id) DO UPDATE SET status = excluded.status, interval_days = excluded.interval_days,
         ease = excluded.ease, due_at = excluded.due_at
       WHERE cards.status <> excluded.status`,
      userId, word.id, word.lang, s.status, s.interval_days, s.ease, s.lapses, s.due_at, now,
    );
    if (isNew && status === 'learning') this.#bump(userId, day, 'learned');
  }

  removeCard(userId: number, wordId: string) {
    this.#db.run('DELETE FROM cards WHERE user_id = ? AND word_id = ?', userId, wordId);
  }

  recordAnswer(user: User, wordId: string, kind: QuestionKind | 'match', correct: boolean, day: string, hour: number) {
    const now = Date.now();
    const card = this.#db.get<Schedule>(
      'SELECT status, interval_days, ease, lapses, due_at FROM cards WHERE user_id = ? AND word_id = ?', user.id, wordId,
    );
    if (card) {
      const next = review(card, correct, now);
      this.#db.run(
        'UPDATE cards SET status = ?, interval_days = ?, ease = ?, lapses = ?, due_at = ? WHERE user_id = ? AND word_id = ?',
        next.status, next.interval_days, next.ease, next.lapses, next.due_at, user.id, wordId,
      );
      if (correct && now >= card.due_at) {
        if (card.interval_days < KNOWN_AFTER_DAYS && next.status === 'known') this.#bump(user.id, day, 'mastered');
        if (card.interval_days < 1 && card.lapses >= 2) this.#bump(user.id, day, 'comeback');
      }
    }
    this.#db.run(
      `INSERT INTO activity VALUES (?, ?, ?, 1, ?)
       ON CONFLICT (user_id, day) DO UPDATE SET xp = xp + excluded.xp, answers = answers + 1, correct = correct + excluded.correct`,
      user.id, day, correct ? (kind === 'spelling' ? 15 : 10) : 0, Number(correct),
    );
    this.#db.run(
      `INSERT INTO counters VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO UPDATE SET value = CASE ?4 WHEN 1 THEN value + 1 ELSE 0 END`,
      user.id, RUN.day, RUN.key, Number(correct),
    );
    if (hour < 4) this.#raise(user.id, day, 'night', 1);
    if (hour === 5 || hour === 6) this.#raise(user.id, day, 'early', 1);
    if (!correct) return;
    const run = this.#db.get<{ value: number }>('SELECT value FROM counters WHERE user_id = ? AND day = ? AND key = ?', user.id, RUN.day, RUN.key)!;
    this.#raise(user.id, day, 'combo', run.value);
    if (kind === 'spelling') this.#bump(user.id, day, 'spelling');
    if (kind === 'synonym' || kind === 'match') this.#bump(user.id, day, 'synonyms');
  }

  /** A lesson, review or spelling round was played to the end. Very short rounds don't count as perfect. */
  finishRound(userId: number, correct: number, total: number, day: string) {
    if (total >= 5 && correct === total) this.#bump(userId, day, 'perfect');
  }

  /** Saves a finished game; returns the previous best, or null on a first play. */
  recordScore(user: User, game: Game, score: number, clean: boolean, day: string): number | null {
    const before = this.#db.get<{ best: number }>(
      'SELECT best FROM scores WHERE user_id = ? AND lang = ? AND game = ?', user.id, user.learning_lang, game,
    );
    this.#db.run(
      `INSERT INTO scores VALUES (?, ?, ?, ?, 1)
       ON CONFLICT (user_id, lang, game) DO UPDATE SET best = max(best, excluded.best), plays = plays + 1`,
      user.id, user.learning_lang, game, score,
    );
    if (game === 'sprint') this.#raise(user.id, day, 'sprint-score', score);
    if (game === 'match') {
      this.#bump(user.id, day, 'matches');
      if (clean) this.#bump(user.id, day, 'clean-match');
    }
    return before?.best ?? null;
  }

  stats(user: User, today: string) {
    const lang = user.learning_lang;
    const cards = this.#db.get<{ words: number; known: number; due: number }>(
      `SELECT count(*) AS words, coalesce(sum(status = 'known'), 0) AS known, coalesce(sum(due_at <= ?), 0) AS due
       FROM cards WHERE user_id = ? AND lang = ?`,
      Date.now(), user.id, lang,
    )!;
    const days = this.#db.all<{ day: string; xp: number }>('SELECT day, xp FROM activity WHERE user_id = ?', user.id);
    const byDay = new Map(days.map((d) => [d.day, d]));
    const week: { day: string; xp: number }[] = [];
    for (let day = today; week.length < 7; day = previousDay(day)) week.unshift({ day, xp: byDay.get(day)?.xp ?? 0 });
    const scores = this.#db.all<{ game: Game; best: number }>('SELECT game, best FROM scores WHERE user_id = ? AND lang = ?', user.id, lang);
    const xpTotal = this.#totalXp(user.id);
    return {
      ...cards,
      learning: cards.words - cards.known,
      xpToday: byDay.get(today)?.xp ?? 0,
      xpTotal,
      rank: rankFor(xpTotal),
      quests: this.quests(user.id, today),
      streak: streakLength(new Set(days.map((d) => d.day)), today),
      week,
      best: Object.fromEntries(scores.map((s) => [s.game, s.best])) as Partial<Record<Game, number>>,
    };
  }
}
