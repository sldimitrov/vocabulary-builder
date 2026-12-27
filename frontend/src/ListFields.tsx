import { t } from './lib/i18n.ts'

/** Title and date, used for a new list and for changing one. */
export function ListFields({ title, dueOn }: { title?: string; dueOn?: string | null }) {
  return (
    <>
      <label>
        {t('Title')}
        <input name="title" required maxLength={80} pattern=".*\S.*" title={t('Enter a title')} autoComplete="off" placeholder={t('Unit 4: travel')} defaultValue={title} />
      </label>
      <label>
        {t('Know the words by')}
        <input name="dueOn" type="date" defaultValue={dueOn ?? ''} />
        <small>{t('Leave it empty if there’s no hurry.')}</small>
      </label>
    </>
  )
}
