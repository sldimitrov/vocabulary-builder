// The questions we ask people about the app, and when. Answers are saved by id: keep the ids when changing a text.
// supabase/queries/feedback.sql shows the answers, so a new question needs a line there too.
import type { Text } from './i18n.ts'

export type Form = 'student' | 'teacher'
type Option = { id: string; text: Text }
export type FormQuestion =
  | { id: string; kind: 'text'; text: Text }
  /** `one` answer, or as many as fit. */
  | { id: string; kind: 'one' | 'many'; text: Text; options: Option[] }

/** Text and single choices are strings, the rest are lists of option ids. */
export type Answers = Record<string, string | string[]>
export type Feedback = { ease: number; answers: Answers; mayContact: boolean }

export const EASE: Record<Form, Text> = {
  student: 'How easy is the app to use?',
  teacher: 'How easy was it to create a group and add words?',
}

export const QUESTIONS: Record<Form, FormQuestion[]> = {
  student: [
    {
      id: 'helps', kind: 'many', text: 'What helps you most?',
      options: [{ id: 'practice', text: 'Practice' }, { id: 'sprint', text: 'Synonym Sprint' }, { id: 'match', text: 'Match' }, { id: 'spelling', text: 'Spelling' }, { id: 'own', text: 'My words' }],
    },
    { id: 'words', kind: 'one', text: 'How are the words for you?', options: [{ id: 'easy', text: 'Too easy' }, { id: 'right', text: 'Just right' }, { id: 'hard', text: 'Too hard' }] },
    {
      id: 'stops', kind: 'many', text: 'What stops you from practising more often?',
      options: [{ id: 'time', text: 'I don’t have time' }, { id: 'forget', text: 'I forget' }, { id: 'boring', text: 'It’s boring' }, { id: 'hard', text: 'It’s hard' }, { id: 'other', text: 'Something else' }],
    },
    { id: 'confused', kind: 'text', text: 'Was there a moment when you didn’t know what to do?' },
    { id: 'change', kind: 'text', text: 'If you could change one thing, what would it be?' },
  ],
  teacher: [
    { id: 'before', kind: 'text', text: 'How did you give your students words before Staywords?' },
    { id: 'confused', kind: 'text', text: 'What was difficult or confusing?' },
    { id: 'progress', kind: 'one', text: 'Do you look at your students’ progress before a lesson?', options: [{ id: 'always', text: 'Yes, regularly' }, { id: 'sometimes', text: 'Sometimes' }, { id: 'no', text: 'No' }] },
    { id: 'lesson', kind: 'text', text: 'Did you change anything in a lesson because of what you saw there?' },
    { id: 'change', kind: 'text', text: 'If we could add just one thing, what should it be?' },
    { id: 'again', kind: 'one', text: 'Will you use Staywords with your next group?', options: [{ id: 'yes', text: 'Yes' }, { id: 'maybe', text: 'Maybe' }, { id: 'no', text: 'No' }] },
  ],
}

/** Leaves out what's empty, so only real answers are saved. */
export const tidy = (answers: Answers): Answers =>
  Object.fromEntries(Object.entries(answers).map(([id, a]) => [id, typeof a === 'string' ? a.trim() : a] as const).filter(([, a]) => a.length > 0))

/** Whether Home invites them: a student after a week, a teacher after two, and only once they've really used the app. */
export function isTimeToAsk(form: Form, since: string, used: boolean, now = Date.now()) {
  return used && now - Date.parse(since) >= (form === 'teacher' ? 14 : 7) * 864e5
}

// "Not now" is remembered on this device. The form stays on the profile.
const key = (userId: string) => `feedback-later ${userId}`
const later = new Set<string>()
export function wasPutOff(userId: string) {
  try {
    return later.has(userId) || localStorage.getItem(key(userId)) !== null
  } catch {
    return later.has(userId)
  }
}
export function putOff(userId: string) {
  later.add(userId)
  try {
    localStorage.setItem(key(userId), 'yes')
  } catch {
    // Some private windows don't allow storage. Then it lasts until the page closes.
  }
}
