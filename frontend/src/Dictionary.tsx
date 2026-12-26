import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { useWordSearch } from './lib/queries.ts'
import { levelName, posName } from './lib/words.ts'

export function Dictionary({ query, onSearch }: { query: string; onSearch: (query: string) => void }) {
  const words = useWordSearch(query)
  const timer = useRef<number>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const type = (text: string) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => onSearch(text.trim()), 200)
  }

  return (
    <main className="dictionary">
      <h1>Dictionary</h1>
      <label>
        Find a word or phrase
        <input type="search" defaultValue={query} onChange={(e) => type(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </label>

      {!query && <p>Type the start of any English word to see its meanings, synonyms and opposites.</p>}
      {query && words.isPending && <p role="status">Searching…</p>}
      {words.isError && (
        <p className="error" role="alert">
          We couldn’t search the dictionary. <button type="button" className="link" onClick={() => words.refetch()}>Try again</button>
        </p>
      )}
      {query && words.data?.length === 0 && (
        <p role="status">Nothing starts with “{query}”. Check the spelling, or try the basic form: “go” instead of “went”.</p>
      )}
      {query && words.data && words.data.length > 0 && (
        <ul className="entries">
          {words.data.map((word) => (
            <li key={word.id}>
              <Link to="/words/$wordId" params={{ wordId: word.id }}>
                <span className="lemma">{word.lemma}</span>
                <span className="pos">{posName(word.pos)}</span>
                <span className="level">{levelName(word.level)}</span>
                <span className="gloss">{word.gloss}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="credits">
        Words from <a href="https://en-word.net/">Open English WordNet</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>),
        based on Princeton WordNet. Levels are estimated from <a href="https://github.com/hermitdave/FrequencyWords">FrequencyWords</a>{' '}
        (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>). We changed some entries.
      </p>
    </main>
  )
}
