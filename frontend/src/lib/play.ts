// Hooks shared by practice and the games.
import { useEffect, useRef, useState } from 'react'
import type { Result } from '../../../supabase/functions/practice/rules.ts'

export type Finish = { result: Result | null; failed: boolean; start: () => void; retry: () => void }

/** Ends the round on the server. `start` does so once, however often it's called. */
export function useFinish(finish: () => Promise<Result>): Finish {
  const started = useRef(false)
  const [state, setState] = useState<{ result: Result | null; failed: boolean }>({ result: null, failed: false })
  const send = () => {
    finish().then(
      (result) => setState({ result, failed: false }),
      () => setState({ result: null, failed: true }),
    )
  }
  return {
    ...state,
    start: () => {
      if (started.current) return
      started.current = true
      send()
    },
    retry: () => {
      setState({ result: null, failed: false })
      send()
    },
  }
}

/** Lets the number keys choose an option. */
export function useOptionKeys(options: string[], choose: (option: string) => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const option = options[Number(event.key) - 1]
      if (option !== undefined && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) choose(option)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
}
