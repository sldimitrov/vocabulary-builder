import { Link } from '@tanstack/react-router'
import { t } from './lib/i18n.ts'
import { dueText } from './lib/dates.ts'
import { isFinished, useMyLists } from './lib/practice.ts'
import { useLists, type Group } from './lib/queries.ts'
import { wordCount } from './lib/words.ts'
import { Icon } from './Icon.tsx'
import { ListBar } from './ListBar.tsx'
import { Dots, Failed } from './Status.tsx'

/** A group's lists, the most urgent first. Students also see how far they are with each. */
export function Lists({ group }: { group: Group }) {
  const lists = useLists(group.id)
  const mine = useMyLists(!group.teaching).data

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
      {lists.data.map((list) => {
        const progress = mine?.find((m) => m.id === list.id)
        return (
          <li key={list.id}>
            <Link to="/lists/$listId" params={{ listId: list.id }} className={progress && isFinished(progress) ? 'finished' : undefined}>
              <Icon name={progress && isFinished(progress) ? 'check' : list.dueOn ? 'calendar' : 'list'} />
              <span>{list.title}{list.dueOn && <small>{dueText(list.dueOn)}</small>}{progress && <ListBar list={progress} />}</span>
              {!progress && <small>{wordCount(list.keys.length)}</small>}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
