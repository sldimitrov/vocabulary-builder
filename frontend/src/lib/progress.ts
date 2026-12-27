// What a teacher sees of their group. The group_progress function in the database decides how each word is going.

/** From needs help to settled. No cell for a word means 'new'. */
export const STATES = ['missing', 'new', 'learning', 'claimed', 'ready', 'known'] as const
export type State = (typeof STATES)[number]

export type Cell = {
  state: Exclude<State, 'new'>
  /** In the last 30 days. */
  misses: number
  /** The latest different wrong words: typed, or chosen from options. */
  mistakes: { given: string; typed: boolean }[]
}
export type GroupWord = { key: string; wordId: string | null; term: string; meaning: string }
/** `days` covers the last four weeks. */
export type StudentProgress = { id: string; days: string[]; lastDay: string | null; words: Record<string, Cell> }
export type GroupProgress = { words: GroupWord[]; students: StudentProgress[] }

/** The same key the database gives a word on a list. */
export const wordKey = (item: { wordId: string | null; synsetId: string | null; customWordId: string | null }) =>
  item.customWordId ?? `${item.wordId} ${item.synsetId}`

export const stateOf = (student: StudentProgress, key: string): State => student.words[key]?.state ?? 'new'
export const isReady = (state: State) => state === 'ready' || state === 'known'
export const readyCount = (student: StudentProgress, words: GroupWord[]) => words.filter((w) => isReady(stateOf(student, w.key))).length

/** The seven days up to today, oldest first. */
export function lastWeek(today: string): string[] {
  const [year, month, date] = today.split('-').map(Number)
  return Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(year!, month! - 1, date! - 6 + i)).toISOString().slice(0, 10))
}

export const daysThisWeek = (student: StudentProgress, today: string) => lastWeek(today).filter((day) => student.days.includes(day)).length

/** Whoever practised least this week comes first. */
export const byPractice = (today: string) => (a: StudentProgress, b: StudentProgress) =>
  daysThisWeek(a, today) - daysThisWeek(b, today) || (a.lastDay ?? '').localeCompare(b.lastDay ?? '')

type ListWords = { dueOn: string | null; first: number; keys: string[] }

/**
 * The list the group is working on, and how many of its words a student has started on average. Null when everyone started everything.
 * It takes the lists in the order practice does: the nearest date first, then the oldest. `first` is the id of a list's first word.
 */
export function currentList<L extends ListWords>(lists: L[], students: StudentProgress[], today: string): { list: L; started: number } | null {
  const due = (list: L) => (list.dueOn !== null && list.dueOn >= today ? list.dueOn : '9999')
  const ordered = [...lists].sort((a, b) => due(a).localeCompare(due(b)) || a.first - b.first)
  for (const list of ordered) {
    const started = students.reduce((n, s) => n + list.keys.filter((key) => stateOf(s, key) !== 'new').length, 0)
    // Rounded down, so it never looks finished while someone still has words to start.
    if (started < list.keys.length * students.length) return { list, started: Math.floor(started / students.length) }
  }
  return null
}

export type Trouble = { word: GroupWord; students: string[]; misses: number; mistakes: Cell['mistakes'] }

/** Words that keep going wrong: for two students or more, or often for one. Words they've since got right don't count. */
export function regularMistakes({ words, students }: GroupProgress): Trouble[] {
  return words
    .map((word) => {
      const wrong = students.flatMap((s) => {
        const cell = s.words[word.key]
        return cell && cell.misses > 0 && !isReady(cell.state) ? [{ id: s.id, cell }] : []
      })
      const mistakes = new Map(wrong.flatMap((w) => w.cell.mistakes).map((m) => [`${m.typed} ${m.given.toLowerCase()}`, m]))
      return { word, students: wrong.map((w) => w.id), misses: wrong.reduce((n, w) => n + w.cell.misses, 0), mistakes: [...mistakes.values()].slice(0, 4) }
    })
    .filter((t) => t.students.length >= 2 || t.misses >= 3)
    .sort((a, b) => b.students.length - a.students.length || b.misses - a.misses)
}
