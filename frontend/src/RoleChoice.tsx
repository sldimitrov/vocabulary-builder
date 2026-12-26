import { Icon } from './Icon.tsx'

const ROLES = [
  { teacher: false, icon: 'people', title: 'I’m a student', about: 'Practise words, with or without a teacher' },
  { teacher: true, icon: 'teach', title: 'I’m a teacher', about: 'Create groups and give them words' },
] as const

/** Student or teacher. Without `onChange` it's an ordinary form field called "role", with nothing chosen yet. */
export function RoleChoice({ legend, isTeacher, onChange }: { legend: string; isTeacher?: boolean; onChange?: (isTeacher: boolean) => void }) {
  return (
    <fieldset className="roles">
      <legend>{legend}</legend>
      {ROLES.map((role) => (
        <label key={role.title}>
          <input
            type="radio"
            name="role"
            value={role.teacher ? 'teacher' : 'student'}
            required
            checked={onChange && isTeacher === role.teacher}
            onChange={onChange && (() => onChange(role.teacher))}
          />
          <Icon name={role.icon} size={24} />
          <span>{role.title}<small>{role.about}</small></span>
        </label>
      ))}
    </fieldset>
  )
}
