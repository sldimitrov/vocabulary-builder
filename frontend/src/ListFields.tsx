/** Title and date, used for a new list and for changing one. */
export function ListFields({ title, dueOn }: { title?: string; dueOn?: string | null }) {
  return (
    <>
      <label>
        Title
        <input name="title" required maxLength={80} pattern=".*\S.*" title="Enter a title" autoComplete="off" placeholder="Unit 4: travel" defaultValue={title} />
      </label>
      <label>
        Know the words by
        <input name="dueOn" type="date" defaultValue={dueOn ?? ''} />
        <small>Leave it empty if there’s no hurry.</small>
      </label>
    </>
  )
}
