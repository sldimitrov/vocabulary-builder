// The app's own words, in Bulgarian or English. The code is written in English, and bg.ts holds the Bulgarian for each text.
import { createElement, Fragment, useSyncExternalStore, type ReactNode } from 'react'
import { bg } from './bg.ts'

export type Language = 'bg' | 'en'
export const LANGUAGES = [{ id: 'bg', name: 'Български' }, { id: 'en', name: 'English' }] as const
/** A text the app can show. Leaving one out of bg.ts is a type error. */
export type Text = keyof typeof bg

// The profile decides, but the welcome page and the first moments after opening the app come before it's loaded.
const KEY = 'language'
let language: Language = 'bg'
try {
  if (localStorage.getItem(KEY) === 'en') language = 'en'
} catch {
  // Some private windows don't allow storage. Then the choice lasts until the page closes.
}

const listeners = new Set<() => void>()
const tellBrowser = () => {
  if (typeof document !== 'undefined') document.documentElement.lang = language
}
tellBrowser()

export const currentLanguage = () => language

export function setLanguage(next: Language) {
  if (next === language) return
  language = next
  tellBrowser()
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // See above.
  }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
/** For App, which draws everything again in the new language. Other code just calls `t` while it draws. */
export const useLanguage = () => useSyncExternalStore(subscribe, currentLanguage)

/** Two texts can be the same in English and differ in Bulgarian. A note after | tells them apart, and is never shown. */
const wording = (text: Text): string => (language === 'bg' ? bg[text] : text.split('|')[0]!)

/** `t('Hello, {name}', { name })`. Call it while drawing, never when a file loads: the language can change. */
export const t = (text: Text, values: Record<string, string | number> = {}) =>
  wording(text).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]))

/** The same, for a sentence with a link or bold words in it. */
export const tx = (text: Text, values: Record<string, ReactNode>) =>
  createElement(Fragment, null, ...wording(text).split(/\{(\w+)\}/).map((part, i) => (i % 2 ? values[part] : part)))

/** For dates and numbers. */
export const locale = () => (language === 'bg' ? 'bg-BG' : 'en-GB')
export const formatNumber = (n: number) => n.toLocaleString(locale())
