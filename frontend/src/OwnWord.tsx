import { t } from './lib/i18n.ts'

/** The fields for a teacher's own word or phrase, used for adding and for editing. */
export function OwnWordFields({ term, explanation, example }: { term?: string; explanation?: string; example?: string }) {
  return (
    <>
      <label>
        {t('Word or phrase')}
        <input name="term" required maxLength={80} pattern=".*\S.*" title={t('Enter a word or phrase')} autoComplete="off" defaultValue={term} />
      </label>
      <label>
        {t('What it means')}
        <input name="explanation" required maxLength={300} pattern=".*\S.*" title={t('Enter an explanation')} autoComplete="off" defaultValue={explanation} />
      </label>
      <label>
        {t('An example, if you like')}
        <input name="example" maxLength={300} autoComplete="off" defaultValue={example} />
      </label>
    </>
  )
}
