import { Link } from '@tanstack/react-router'
import { useWord, type WordLink } from './lib/queries.ts'
import { levelName, posName } from './lib/words.ts'

export function WordPage({ id }: { id: string }) {
  const word = useWord(id)

  if (word.isPending) return <main><p role="status">Loading…</p></main>
  if (word.isError) {
    return (
      <main>
        <p className="error" role="alert">
          We couldn’t load this word. <button type="button" className="link" onClick={() => word.refetch()}>Try again</button>
        </p>
      </main>
    )
  }
  if (!word.data) {
    return (
      <main>
        <h1>We don’t have this word</h1>
        <p><Link to="/dictionary">Search the dictionary</Link></p>
      </main>
    )
  }

  const { lemma, pos, level, senses, moreSenses } = word.data
  return (
    <main className="word">
      <div>
        <h1>{lemma}</h1>
        <p className="pos">{posName(pos)}, {level ? `about ${levelName(level)}` : 'rare'}</p>
      </div>
      <ol className="senses">
        {senses.map((sense, i) => (
          <li key={i}>
            <p>{sense.gloss}</p>
            {sense.examples.slice(0, 2).map((example) => <p key={example} className="example">“{example}”</p>)}
            <dl>
              <Words label="Same meaning" words={sense.synonyms} />
              <Words label="Close in meaning" words={sense.similar} />
              <Words label="Opposite" words={sense.antonyms} />
            </dl>
          </li>
        ))}
      </ol>
      {moreSenses > 0 && <p>And {moreSenses} rarer {moreSenses === 1 ? 'meaning' : 'meanings'}.</p>}
    </main>
  )
}

function Words({ label, words }: { label: string; words: WordLink[] }) {
  if (words.length === 0) return null
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {words.map((word, i) => (
          <span key={word.id}>
            {i > 0 && ', '}
            <Link to="/words/$wordId" params={{ wordId: word.id }}>{word.lemma}</Link>
          </span>
        ))}
      </dd>
    </div>
  )
}
