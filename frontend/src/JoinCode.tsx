import { useState } from 'react'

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
      <span>Join code</span>
      <strong>{readable}</strong>
      <button type="button" onClick={copy}>Copy</button>
      <span role="status">{note}</span>
    </div>
  )
}
