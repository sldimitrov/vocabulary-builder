import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { t, tx } from './lib/i18n.ts'
import { useWordSearch } from './lib/queries.ts'
import { levelName, posName } from './lib/words.ts'
import { Failed, Loader } from './Status.tsx'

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
      <h1>{t('Dictionary')}</h1>
      <label>
        {t('Find a word or phrase')}
        <input type="search" defaultValue={query} onChange={(e) => type(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </label>

      {!query && <p>{t('Type the start of any English word to see its meanings, synonyms and opposites.')}</p>}
      {query && words.isPending && <Loader label={t('Searching')} />}
      {words.isError && (
        <Failed retry={() => words.refetch()}>{t('We couldn’t search the dictionary.')}</Failed>
      )}
      {query && words.data?.length === 0 && (
        <p role="status">{t('Nothing starts with “{query}”.', { query })} {t('Check the spelling, or try the basic form: “go” instead of “went”.')}</p>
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
        {tx('Words from {wordnet} ({by}), based on Princeton WordNet. Levels are estimated from {frequency} ({sa}). We changed some entries.', {
          wordnet: <a href="https://en-word.net/">Open English WordNet</a>,
          by: <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>,
          frequency: <a href="https://github.com/hermitdave/FrequencyWords">FrequencyWords</a>,
          sa: <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>,
        })}{' '}
        <Link to="/credits">{t('All credits and licences')}</Link>
      </p>
    </main>
  )
}
