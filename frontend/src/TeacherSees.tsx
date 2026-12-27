import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'

/** Tells students what the group_progress function shows their teacher. Keep the two in step. */
export function TeacherSees() {
  return (
    <div className="sees">
      <h3><Icon name="teach" />{t('What your teacher sees')}</h3>
      <p>{t('The days you practise, and how you’re doing with the words on this group’s lists, including your wrong answers.')}</p>
      <p>{t('They can’t see your own words, your level, your scores or your email. If a word of yours is also on a list, they see how you’re doing with it, including your earlier answers.')}</p>
    </div>
  )
}
