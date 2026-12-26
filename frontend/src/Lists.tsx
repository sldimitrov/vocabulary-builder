import { Link } from '@tanstack/react-router'
import { dueText } from './lib/dates.ts'
import { useLists, type Group } from './lib/queries.ts'
import { wordCount } from './lib/words.ts'

/** A group's lists, the most urgent first. */
export function Lists({ group }: { group: Group }) {
  const lists = useLists(group.id)

  if (lists.isPending) return <p role="status">Loading the lists…</p>
  if (lists.isError) {
    return (
      <p className="error" role="alert">
        We couldn’t load the lists. <button type="button" className="link" onClick={() => lists.refetch()}>Try again</button>
      </p>
    )
  }
  if (lists.data.length === 0) {
    return <p>{group.teaching ? 'No lists yet. Create one, and your students see it right away.' : 'No lists yet. Your teacher’s words will appear here.'}</p>
  }
  return (
    <ul className="entries">
      {lists.data.map((list) => (
        <li key={list.id}>
          <Link to="/lists/$listId" params={{ listId: list.id }}>
            <span className="lemma">{list.title}</span>
            <span />
            <span className="level">{wordCount(list.words)}</span>
            {list.dueOn && <span className="gloss">{dueText(list.dueOn)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
