import { Link, useCanGoBack, useRouter } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'
import { useWord, type WordLink } from './lib/queries.ts'
import { levelName, posName } from './lib/words.ts'
import { PickWord } from './OwnWords.tsx'
import { Speak } from './Speak.tsx'
import { Failed, Loader } from './Status.tsx'

/** The games whose results can open a word. The word is then in the game's own address, so the results stay underneath. */
export type WordHost = '/games/sprint' | '/games/match'

/** `host` is the game it was opened from. */
export function WordPage({ id, userId, host }: { id: string; userId: string; host?: WordHost }) {
  return (
    <main className="word">
      <GoBack host={host} />
      <Entry id={id} userId={userId} host={host} />
    </main>
  )
}

/** Shows a word over a game's results. The game only hides: leaving its address would lose the results. */
export function WithWord({ id, userId, host, children }: { id?: string; userId: string; host: WordHost; children: ReactNode }) {
  return (
    <>
      <div hidden={id !== undefined}>{children}</div>
      {id !== undefined && <WordPage key={id} id={id} userId={userId} host={host} />}
    </>
  )
}

/** Does the same as the phone's own back button. */
function GoBack({ host }: { host?: WordHost }) {
  const router = useRouter()
  if (useCanGoBack()) return <div><button type="button" onClick={() => router.history.back()}><Icon name="back" />{t('Back')}</button></div>
  return host ? <div><Link to={host} replace className="button"><Icon name="back" />{t('Back')}</Link></div> : null
}

export function WordLinkTo({ id, host, children }: { id: string; host?: WordHost; children: ReactNode }) {
  if (host) return <Link to={host} search={{ word: id }}>{children}</Link>
  return <Link to="/words/$wordId" params={{ wordId: id }}>{children}</Link>
}

function Entry({ id, userId, host }: { id: string; userId: string; host?: WordHost }) {
  const word = useWord(id)

  if (word.isPending) return <Loader />
  if (word.isError) {
    return <Failed retry={() => word.refetch()}>{t('We couldn’t load this word.')}</Failed>
  }
  if (!word.data) {
    return (
      <>
        <h1>{t('We don’t have this word')}</h1>
        <p><Link to="/dictionary">{t('Search the dictionary')}</Link></p>
      </>
    )
  }

  const { lemma, pos, level, senses, moreSenses } = word.data
  return (
    <>
      <div>
        <h1>{lemma} <Speak text={lemma} /></h1>
        <p className="pos">{posName(pos)}, {level ? t('about {level}', { level: levelName(level) }) : t('rare')}</p>
      </div>
      <ol className="senses">
        {senses.map((sense, i) => (
          <li key={i}>
            <p>{sense.gloss}</p>
            {sense.examples.slice(0, 2).map((example) => <p key={example} className="example">“{example}”</p>)}
            <dl>
              <Words label={t('Same meaning')} words={sense.synonyms} host={host} />
              <Words label={t('Close in meaning')} words={sense.similar} host={host} />
              <Words label={t('Opposite')} words={sense.antonyms} host={host} />
            </dl>
            <PickWord userId={userId} wordId={id} synsetId={sense.id} />
          </li>
        ))}
      </ol>
      {moreSenses > 0 && <p>{moreSenses === 1 ? t('And 1 rarer meaning.') : t('And {n} rarer meanings.', { n: moreSenses })}</p>}
    </>
  )
}

function Words({ label, words, host }: { label: string; words: WordLink[]; host?: WordHost }) {
  if (words.length === 0) return null
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {words.map((word, i) => (
          <span key={word.id}>
            {i > 0 && ', '}
            <WordLinkTo id={word.id} host={host}>{word.lemma}</WordLinkTo>
          </span>
        ))}
      </dd>
    </div>
  )
}
