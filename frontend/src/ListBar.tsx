// How far a student has got with a teacher's list.
import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'
import type { MyList } from './lib/practice.ts'

const text = ({ started, ready, total }: MyList) =>
  ready === total ? t('All words ready')
  : started === total ? t('All started, {ready} of {total} ready', { ready, total })
  : t('{started} of {total} words started', { started, total })

/** The strong part is ready, the lighter part is started. */
export function ListBar({ list }: { list: MyList }) {
  const width = (n: number) => ({ width: `${(n / list.total) * 100}%` })
  return (
    <span className="list-bar">
      <small>{text(list)}</small>
      <span className="meter two" aria-hidden="true"><span style={width(list.ready)} /><span style={width(list.started - list.ready)} /></span>
    </span>
  )
}

/** After a practice: which lists it moved forward, and what's left. */
export function ListsMoved({ moved }: { moved: { list: MyList; added: number }[] }) {
  if (moved.length === 0) return null
  return (
    <ul className="moved">
      {moved.map(({ list, added }) => (
        <li key={list.id}>
          <strong><Icon name="list" />{list.title}</strong>
          <span>{added === 1 ? t('1 new word') : t('{n} new words', { n: added })}. {list.started < list.total && t('{n} left to start.', { n: list.total - list.started })}</span>
          <ListBar list={list} />
        </li>
      ))}
    </ul>
  )
}
