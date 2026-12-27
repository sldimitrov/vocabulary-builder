import { Link } from '@tanstack/react-router'
import { t } from './lib/i18n.ts'
import { dueText } from './lib/dates.ts'
import { useLists, type Group } from './lib/queries.ts'
import { wordCount } from './lib/words.ts'
import { Icon } from './Icon.tsx'
import { Dots, Failed } from './Status.tsx'

/** A group's lists, the most urgent first. */
export function Lists({ group }: { group: Group }) {
  const lists = useLists(group.id)

  if (lists.isPending) return <Dots label={t('Loading the lists')} />
  if (lists.isError) {
    return (
      <Failed retry={() => lists.refetch()}>{t('We couldn’t load the lists.')}</Failed>
    )
  }
  if (lists.data.length === 0) {
    return <p>{group.teaching ? t('No lists yet. Create one, and your students see it right away.') : t('No lists yet. Your teacher’s words will appear here.')}</p>
  }
  return (
    <ul className="rows">
      {lists.data.map((list) => (
        <li key={list.id}>
          <Link to="/lists/$listId" params={{ listId: list.id }}>
            <Icon name={list.dueOn ? 'calendar' : 'list'} />
            <span>{list.title}{list.dueOn && <small>{dueText(list.dueOn)}</small>}</span>
            <small>{wordCount(list.words)}</small>
          </Link>
        </li>
      ))}
    </ul>
  )
}
