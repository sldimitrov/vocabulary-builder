// Changing a group, and getting out of one.
import { useState, type SubmitEvent } from 'react'
import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'
import { useRemoveStudent, useRenameGroup, type Group } from './lib/queries.ts'

export function RenameGroup({ group }: { group: Group }) {
  const rename = useRenameGroup(group.id)
  const [text, setText] = useState(group.name)

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    rename.mutate(text.trim(), { onSuccess: () => setText(text.trim()) })
  }
  return (
    <details>
      <summary>{t('Rename this group')}</summary>
      <form className="panel" onSubmit={submit}>
        <label>
          {t('Group name')}
          <input value={text} onChange={(e) => { setText(e.target.value); rename.reset() }} required maxLength={80} pattern=".*\S.*" title={t('Enter a name')} autoComplete="off" />
          <small>{t('Your students see this.')}</small>
        </label>
        {rename.isError && <p className="error" role="alert">{t('We couldn’t save the name. Try again.')}</p>}
        <div className="buttons">
          <button type="submit" className="primary" disabled={rename.isPending || text.trim() === group.name}><Icon name="check" />{t('Save name')}</button>
          <span role="status">{rename.isSuccess && t('Saved')}</span>
        </div>
      </form>
    </details>
  )
}

/** For the teacher, on a student's page. */
export function RemoveStudent({ group, student, onDone }: { group: Group; student: { id: string; name: string }; onDone: () => void }) {
  return (
    <EndMembership groupId={group.id} userId={student.id} onDone={onDone} open={t('Remove from this group')} yes={t('Yes, remove')} no={t('Keep')}
      failed={t('We couldn’t remove this student. Try again.')}>
      {t('Remove {student} from {group}? They stop getting its words, and you stop seeing their progress. They keep their account, and if they join again with the group’s code, their progress comes back.', { student: student.name, group: group.name })}
    </EndMembership>
  )
}

/** For a student, on the group's page. */
export function LeaveGroup({ group, userId, onDone }: { group: Group; userId: string; onDone: () => void }) {
  return (
    <EndMembership groupId={group.id} userId={userId} onDone={onDone} open={t('Leave this group')} yes={t('Yes, leave')} no={t('Stay')}
      failed={t('We couldn’t take you out of the group. Try again.')}>
      {t('Leave {group}? You stop getting its words, and your teacher stops seeing your progress. To come back, you need the group’s code.', { group: group.name })}
    </EndMembership>
  )
}

function EndMembership({ groupId, userId, open, yes, no, failed, onDone, children }: {
  groupId: string; userId: string; open: string; yes: string; no: string; failed: string; onDone: () => void; children: React.ReactNode
}) {
  const remove = useRemoveStudent(groupId)
  const [sure, setSure] = useState(false)
  if (!sure) return <div><button type="button" className="danger" onClick={() => setSure(true)}><Icon name="exit" />{open}</button></div>
  return (
    <div className="panel" role="group" aria-label={open}>
      <p>{children}</p>
      {remove.isError && <p className="error" role="alert">{failed}</p>}
      <div className="buttons">
        <button type="button" className="danger" disabled={remove.isPending} onClick={() => remove.mutate(userId, { onSuccess: onDone })}><Icon name="exit" />{yes}</button>
        <button type="button" autoFocus onClick={() => setSure(false)}>{no}</button>
      </div>
    </div>
  )
}
