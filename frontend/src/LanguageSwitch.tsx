import { currentLanguage, LANGUAGES, setLanguage } from './lib/i18n.ts'

/** For visitors: one tap to the other language. Signed in, it's in the profile. */
export function LanguageSwitch() {
  const other = LANGUAGES.find(({ id }) => id !== currentLanguage())!
  return <button type="button" className="quiet" lang={other.id} onClick={() => setLanguage(other.id)}>{other.name}</button>
}
