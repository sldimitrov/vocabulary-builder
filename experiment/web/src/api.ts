import type { WordDetail } from '../../server/lexicon.ts';
import type { Game, Progress } from '../../server/progress.ts';
import type { Pair, Question } from '../../server/questions.ts';
import type { BadgeId, Rank, Rewards } from '../../server/rewards.ts';

export type { BadgeId, Rank, Rewards, Game, Pair, Question, WordDetail };
export type Language = { code: string; name: string; speech: string };
export type Me = {
  username: string; native: string | null; learning: string; level: number | null; dailyGoal: number;
  stats: ReturnType<Progress['stats']>;
};
export type Status = 'learning' | 'known';
export type Entry = {
  id: string; lemma: string; pos: string; level: number | null; gloss: string; status: Status; mastery: number; dueAt: number;
};
export type SearchHit = Omit<Entry, 'status' | 'mastery' | 'dueAt'> & { status: Status | null };
export type WordPage = WordDetail & { card: { status: Status; mastery: number; dueAt: number } | null };
export type BadgeView = ReturnType<Progress['badges']>[number];

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Timezone': timezone },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check that it's running, then try again.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error ?? 'Something went wrong. Try again.', res.status);
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: <T>(path: string, body: unknown) => request<T>('DELETE', path, body),
};
