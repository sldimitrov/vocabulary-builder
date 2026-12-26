/** The rules of the game: ranks, badges and daily quests. Pure data and functions, no database. */

// --- Ranks ----------------------------------------------------------------

const RANKS: [xp: number, title: string][] = [
  [0, 'Reader'], [150, 'Note-taker'], [400, 'Copyist'], [800, 'Scribe'], [1500, 'Proofreader'], [2500, 'Editor'],
  [4000, 'Translator'], [6500, 'Wordsmith'], [10_000, 'Linguist'], [15_000, 'Etymologist'], [25_000, 'Lexicographer'],
];
export type Rank = { number: number; title: string; from: number; to: number | null };

export function rankFor(xp: number): Rank {
  const i = RANKS.findLastIndex(([needed]) => xp >= needed);
  return { number: i + 1, title: RANKS[i]![1], from: RANKS[i]![0], to: RANKS[i + 1]?.[0] ?? null };
}

// --- Badges ---------------------------------------------------------------

/** Each badge can be earned four times over, in a better material each time. */
export const MATERIALS = ['Pencil', 'Ink', 'Marker', 'Foil'] as const;

export type BadgeId =
  | 'words' | 'mastered' | 'streak' | 'correct' | 'sprint' | 'combo' | 'match' | 'spelling'
  | 'perfect' | 'comeback' | 'goal' | 'quests' | 'night' | 'early';
export type Badge = {
  id: BadgeId;
  title: string;
  about: (n: string) => string;
  targets: number[];
  /** Shown only as a riddle until earned. */
  secret?: string;
};
export const BADGES: Badge[] = [
  { id: 'words', title: 'Collector', about: (n) => `${n} words in your dictionary`, targets: [10, 50, 250, 1000] },
  { id: 'mastered', title: 'By heart', about: (n) => `${n} words mastered through practice`, targets: [5, 25, 100, 500] },
  { id: 'streak', title: 'Slow burn', about: (n) => `${n} days of practice in a row`, targets: [3, 7, 30, 100] },
  { id: 'correct', title: 'Quite right', about: (n) => `${n} right answers`, targets: [50, 250, 1000, 5000] },
  { id: 'combo', title: 'Unbroken', about: (n) => `${n} right answers in a row`, targets: [10, 20, 40, 80] },
  { id: 'sprint', title: 'Quick thinker', about: (n) => `${n} points in one Synonym Sprint`, targets: [100, 300, 600, 900] },
  { id: 'match', title: 'Perfect pair', about: (n) => `${n} points in one Match`, targets: [150, 220, 250, 270] },
  { id: 'spelling', title: 'Letter by letter', about: (n) => `${n} words spelled right`, targets: [10, 50, 250, 1000] },
  { id: 'perfect', title: 'Clean copy', about: (n) => `${n} rounds without a miss`, targets: [1, 10, 50, 200] },
  { id: 'comeback', title: 'Second wind', about: (n) => `${n} tricky words won back`, targets: [3, 15, 60, 200] },
  { id: 'goal', title: 'On target', about: (n) => `Daily goal reached on ${n} days`, targets: [1, 7, 30, 100] },
  { id: 'quests', title: 'Errand runner', about: (n) => `${n} daily quests finished`, targets: [3, 15, 60, 200] },
  { id: 'night', title: 'Night owl', about: () => 'Answered between midnight and 4 am', targets: [1], secret: 'Some words only come out after dark.' },
  { id: 'early', title: 'Early bird', about: () => 'Answered between 5 and 7 am', targets: [1], secret: 'It gets the worm.' },
];

export type Unlocked = { id: BadgeId; title: string; tier: number; about: string };
export function describe(badge: Badge, tier: number): string {
  const n = badge.targets[tier]!;
  const text = badge.about(n.toLocaleString('en'));
  return n === 1 ? text.replace(/\b(rounds|days)\b/, (word) => word.slice(0, -1)) : text;
}

// --- Daily quests ---------------------------------------------------------

export const QUEST_XP = 30;
export const ALL_QUESTS_XP = 60;
export const QUESTS_PER_DAY = 3;

export type Counter =
  | 'learned' | 'spelling' | 'synonyms' | 'combo' | 'perfect' | 'sprint-score' | 'matches' | 'clean-match'
  | 'mastered' | 'comeback' | 'goal' | 'quests' | 'night' | 'early';
export type Quest = { id: string; title: string; counter: Counter; target: number; path: string };
const QUESTS: Quest[] = [
  { id: 'learn-5', title: 'Learn 5 new words', counter: 'learned', target: 5, path: 'learn' },
  { id: 'perfect-1', title: 'Finish a lesson or spelling round without a miss', counter: 'perfect', target: 1, path: 'learn' },
  { id: 'spell-6', title: 'Spell 6 words right', counter: 'spelling', target: 6, path: 'spelling' },
  { id: 'spell-12', title: 'Spell 12 words right', counter: 'spelling', target: 12, path: 'spelling' },
  { id: 'synonyms-15', title: 'Find 15 synonyms', counter: 'synonyms', target: 15, path: 'sprint' },
  { id: 'sprint-120', title: 'Score 120 in one Synonym Sprint', counter: 'sprint-score', target: 120, path: 'sprint' },
  { id: 'combo-10', title: 'Get 10 right in a row', counter: 'combo', target: 10, path: 'sprint' },
  { id: 'match-2', title: 'Play Match twice', counter: 'matches', target: 2, path: 'match' },
  { id: 'match-clean', title: 'Clear a Match without a miss', counter: 'clean-match', target: 1, path: 'match' },
];

/** The same three all day for one player, each sending them to a different part of the app. */
export function questsFor(userId: number, day: string): Quest[] {
  const score = (quest: Quest) => {
    let hash = 2166136261; // FNV-1a, with a final mix so similar days give unrelated picks
    for (const char of `${userId}|${day}|${quest.id}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    return (hash ^ (hash >>> 13)) >>> 0;
  };
  const picked: Quest[] = [];
  for (const quest of QUESTS.toSorted((a, b) => score(a) - score(b))) {
    if (picked.length < QUESTS_PER_DAY && !picked.some((p) => p.path === quest.path)) picked.push(quest);
  }
  return picked;
}

/** What an action earned, for the client to celebrate. */
export type Rewards = {
  xp: number;
  unlocked: Unlocked[];
  rankUp: Rank | null;
  quests: { title: string; xp: number }[];
};
