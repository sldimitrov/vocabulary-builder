import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'

const ROLES = [
  { teacher: false, icon: 'people', title: 'I’m a student', about: 'Practise words, with or without a teacher' },
  { teacher: true, icon: 'teach', title: 'I’m a teacher', about: 'Create groups and give them words' },
] as const

/** Student or teacher, with the current one marked. */
export function RoleChoice({ legend, isTeacher, onChange }: { legend: string; isTeacher: boolean; onChange: (isTeacher: boolean) => void }) {
  return (
    <fieldset className="roles">
      <legend>{legend}</legend>
      {ROLES.map((role) => (
        <label key={role.title}>
          <input type="radio" name="role" checked={isTeacher === role.teacher} onChange={() => onChange(role.teacher)} />
          <Icon name={role.icon} size={24} />
          <span>{t(role.title)}<small>{t(role.about)}</small></span>
        </label>
      ))}
    </fieldset>
  )
}

/** The same choice as a step of its own: one tap leads on. */
export function RoleStep({ onPick }: { onPick: (isTeacher: boolean) => void }) {
  return (
    <div className="roles">
      {ROLES.map((role) => (
        <button key={role.title} type="button" onClick={() => onPick(role.teacher)}>
          <Icon name={role.icon} size={24} />
          <span>{t(role.title)}<small>{t(role.about)}</small></span>
          <Icon name="next" />
        </button>
      ))}
    </div>
  )
}
