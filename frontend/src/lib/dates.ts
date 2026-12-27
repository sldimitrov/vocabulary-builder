import { locale, t } from './i18n.ts'

// Dates are plain days written "2027-01-14", meant in the reader's own timezone.

export function today(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

/** "Thursday 14 January", with the year when it isn't this one. */
export function readableDay(day: string, now = new Date()): string {
  const [year, month, date] = day.split('-').map(Number)
  return new Intl.DateTimeFormat(locale(), {
    weekday: 'long', day: 'numeric', month: 'long', ...(year !== now.getFullYear() && { year: 'numeric' }),
  }).format(new Date(year, month - 1, date)).replace(/^([A-Za-z]+),/, '$1') // Bulgarian keeps its comma
}

/** What's needed soonest first, then lists without a date, then past ones with the latest first. */
export function byUrgency(a: { dueOn: string | null }, b: { dueOn: string | null }, now = today()): number {
  const stage = (day: string | null) => (day === null ? 1 : day >= now ? 0 : 2)
  const difference = stage(a.dueOn) - stage(b.dueOn)
  if (difference || a.dueOn === null || b.dueOn === null) return difference
  return stage(a.dueOn) === 0 ? a.dueOn.localeCompare(b.dueOn) : b.dueOn.localeCompare(a.dueOn)
}

export function dueText(day: string): string {
  if (day === today()) return t('Know them by today')
  return t(day > today() ? 'Know them by {day}' : 'Was for {day}', { day: readableDay(day) })
}

/** When a practised word is asked again. Days are counted by the calendar, as people do. */
export function comesBack(at: string, now = new Date()): string {
  const due = new Date(at)
  if (due <= now) return t('ready to practise')
  const day = (time: Date) => Date.UTC(time.getFullYear(), time.getMonth(), time.getDate())
  const days = Math.round((day(due) - day(now)) / 86_400_000)
  return days === 0 ? t('back later today') : days === 1 ? t('back tomorrow') : t('back in {n} days', { n: days })
}

/** "today", "yesterday" or "on Thursday 14 January". */
export function dayAgo(day: string, now = new Date()): string {
  if (day >= today(now)) return t('today')
  if (day === today(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return t('yesterday')
  return t('on {day}', { day: readableDay(day, now) })
}

/** "M" for a Monday. */
export const weekday = (day: string) => new Intl.DateTimeFormat(locale(), { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(day)).toUpperCase()

/** "January 2027" */
export const monthOf = (at: string) => new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(new Date(at))
