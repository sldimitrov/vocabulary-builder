import { Link } from '@tanstack/react-router'
import { useState, type SubmitEvent } from 'react'
import { AddWords } from './AddWords.tsx'
import { ListProgress } from './GroupProgress.tsx'
import { ListFields } from './ListFields.tsx'
import { dueText } from './lib/dates.ts'
import { useDeleteList, useEditCustomWord, useGroups, useList, useRemoveItem, useUpdateList, type ListItem, type WordList } from './lib/queries.ts'
import { posName, readOwnWord, wordCount } from './lib/words.ts'
import { OwnWordFields } from './OwnWord.tsx'
import { Icon } from './Icon.tsx'
import { Failed, Loader } from './Status.tsx'

export function ListPage({ id, userId, openGroup }: { id: string; userId: string; openGroup: (id: string) => void }) {
  const list = useList(id)
  const groups = useGroups(userId)

  if (list.isPending || groups.isPending) return <main><Loader /></main>
  if (list.isError || groups.isError) {
    const retry = () => { void list.refetch(); void groups.refetch() }
    return (
      <main>
        <Failed retry={retry}>We couldn’t load this list.</Failed>
      </main>
    )
  }
  const group = groups.data.find((g) => g.id === list.data?.groupId)
  if (!list.data || !group) {
    return (
      <main>
        <h1>This list isn’t here</h1>
        <p>It may have been deleted. <Link to="/">Go to Home</Link></p>
      </main>
    )
  }

  const { items } = list.data
  return (
    <main className="stack list">
      <div>
        <p><Link to="/groups/$groupId" params={{ groupId: group.id }} className="up"><Icon name="back" />{group.name}</Link></p>
        <h1>{list.data.title}</h1>
        <p>{wordCount(items.length)}</p>
        {list.data.dueOn && <p className="date"><Icon name="calendar" />{dueText(list.data.dueOn)}</p>}
      </div>
      {group.teaching && group.students.length > 0 && items.length > 0 && <ListProgress group={group} list={list.data} />}
      {group.teaching && <AddWords list={list.data} />}
      {items.length === 0 && !group.teaching && <p>Your teacher hasn’t added any words yet.</p>}
      {items.length > 0 && (
        <ul className="items">
          {items.map((item) => <Item key={item.id} item={item} listId={id} teaching={group.teaching} />)}
        </ul>
      )}
      {group.teaching && <Settings list={list.data} onDeleted={() => openGroup(group.id)} />}
    </main>
  )
}

function Item({ item, listId, teaching }: { item: ListItem; listId: string; teaching: boolean }) {
  const remove = useRemoveItem(listId)
  const edit = useEditCustomWord()
  const [editing, setEditing] = useState(false)

  if (editing && item.customWordId) {
    const submit = (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault()
      edit.mutate({ id: item.customWordId!, ...readOwnWord(event.currentTarget) }, { onSuccess: () => setEditing(false) })
    }
    return (
      <li>
        <form className="stack" onSubmit={submit}>
          <OwnWordFields term={item.term} explanation={item.meaning} example={item.examples[0]} />
          {edit.isError && <p className="error" role="alert">We couldn’t save this. Try again.</p>}
          <div className="buttons">
            <button type="submit" className="primary" disabled={edit.isPending}><Icon name="check" />Save</button>
            <button type="button" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      </li>
    )
  }
  return (
    <li>
      <p>
        <span className="lemma">
          {item.wordId ? <Link to="/words/$wordId" params={{ wordId: item.wordId }}>{item.term}</Link> : item.term}
        </span>{' '}
        {item.pos && <span className="pos">{posName(item.pos)}</span>}
      </p>
      <p>{item.meaning}</p>
      {item.examples.slice(0, 1).map((example) => <p key={example} className="example">“{example}”</p>)}
      {teaching && (
        <div className="buttons">
          {item.customWordId && <button type="button" className="quiet" aria-label={`Edit ${item.term}`} onClick={() => setEditing(true)}><Icon name="pencil" />Edit</button>}
          <button type="button" className="quiet danger" aria-label={`Remove ${item.term}`} disabled={remove.isPending} onClick={() => remove.mutate(item.id)}><Icon name="bin" />Remove</button>
        </div>
      )}
      {remove.isError && <p className="error" role="alert">We couldn’t remove this word. Try again.</p>}
    </li>
  )
}

function Settings({ list, onDeleted }: { list: WordList; onDeleted: () => void }) {
  const update = useUpdateList(list.id)
  const remove = useDeleteList(list.id)
  const [sure, setSure] = useState(false)

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    update.mutate({ title: String(form.get('title')).trim(), dueOn: String(form.get('dueOn')) || null })
  }

  return (
    <details>
      <summary>Change or delete this list</summary>
      <form className="panel" onSubmit={submit}>
        <ListFields title={list.title} dueOn={list.dueOn} />
        {update.isError && <p className="error" role="alert">We couldn’t save the changes. Try again.</p>}
        <div className="buttons">
          <button type="submit" className="primary" disabled={update.isPending}><Icon name="check" />Save</button>
          {!sure && <button type="button" className="danger" onClick={() => setSure(true)}><Icon name="bin" />Delete list</button>}
          <span role="status">{update.isSuccess && 'Saved'}</span>
        </div>
        {sure && (
          <div className="buttons" role="group" aria-label="Delete this list?">
            <p>Delete this list for everyone in the group?</p>
            <button type="button" className="danger" disabled={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: onDeleted })}><Icon name="bin" />Yes, delete it</button>
            <button type="button" onClick={() => setSure(false)}>Keep it</button>
          </div>
        )}
        {remove.isError && <p className="error" role="alert">We couldn’t delete the list. Try again.</p>}
      </form>
    </details>
  )
}
