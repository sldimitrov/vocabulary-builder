import { useState } from 'react'
import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'

export function JoinCode({ code }: { code: string }) {
  const [note, setNote] = useState('')
  const readable = `${code.slice(0, 4)}-${code.slice(4)}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(readable)
      setNote('Copied')
    } catch {
      setNote('Copying didn’t work. Select the code instead.')
    }
  }

  return (
    <div className="code">
      <span>{t('Join code')}</span>
      <strong>{readable}</strong>
      <button type="button" onClick={copy}><Icon name="copy" />{t('Copy')}</button>
      <span role="status">{note}</span>
    </div>
  )
}
