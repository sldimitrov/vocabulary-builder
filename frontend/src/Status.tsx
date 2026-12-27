// What a screen shows while it waits, and when something went wrong.
import type { ReactNode } from 'react'
import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'

/** In the middle of the screen: a word being highlighted, over and over. */
export function Loader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="loader" role="status">
      <span className="loader-word" aria-hidden="true">Aa</span>
      <span className="sr">{label}</span>
    </div>
  )
}

/** For a part of a screen that is already showing. */
export function Dots({ label = 'Loading' }: { label?: string }) {
  return (
    <p className="dots" role="status">
      <i /><i /><i />
      <span className="sr">{label}</span>
    </p>
  )
}

export function Failed({ children, retry }: { children: ReactNode; retry: () => void }) {
  return (
    <div className="failed" role="alert">
      <p>{children}</p>
      <button type="button" onClick={retry}><Icon name="repeat" />{t('Try again')}</button>
    </div>
  )
}
