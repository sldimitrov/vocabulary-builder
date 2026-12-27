import { useRef, useState, type CSSProperties, type SubmitEvent } from 'react'
import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'
import { boxesFor, isFull, isRightLetter, readLetters, spelled } from './lib/spell.ts'

/**
 * A word with its first letter filled in and a box for each letter to type.
 * One real, see-through text field lies over the boxes, so any keyboard, Backspace and screen readers work as usual.
 */
export function SpellBoxes({ answer, given, onSubmit }: { answer: string; given: string | null; onSubmit: (value: string) => void }) {
  const [boxes] = useState(() => boxesFor(answer))
  const [letters, setLetters] = useState<string[]>([])
  const input = useRef<HTMLInputElement>(null)
  const answered = given !== null
  const full = isFull(letters, boxes)
  const longest = Math.max(...boxes.map((word) => word.length))

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (full) onSubmit(spelled(letters, boxes))
  }
  // Letters are only added and removed at the end, so the cursor stays there.
  const toEnd = () => input.current?.setSelectionRange(letters.length, letters.length)
  const count = boxes.flat().filter((box) => box.given || box.slot !== null).length
  const first = boxes.flat().find((box) => box.given)?.char ?? ''

  return (
    <form className="spell" onSubmit={submit}>
      <div className="boxes" style={{ '--letters': longest } as CSSProperties}>
        {boxes.map((word, i) => (
          <span key={i} className="boxes-word" aria-hidden="true">
            {word.map((box, j) => {
              if (box.given) return <b key={j} className="box first">{box.char}</b>
              if (box.slot === null) return <b key={j} className="box fixed">{box.char}</b>
              const letter = letters[box.slot]
              const state = answered ? (isRightLetter(letter, box) ? 'right' : 'wrong') : box.slot === letters.length ? 'now' : letter ? 'filled' : ''
              return <b key={j} className={`box ${state}`}>{letter ?? (answered ? box.char : '')}</b>
            })}
          </span>
        ))}
        <input ref={input} value={letters.join('')} onChange={(e) => setLetters(readLetters(e.target.value, boxes))} onSelect={toEnd} readOnly={answered} autoFocus
          aria-label={t('The word starts with {first} and has {count} letters. Type the rest.', { first, count })}
          autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="done" />
      </div>
      {!answered && (
        <div className="buttons">
          <button type="submit" className="primary" disabled={!full}><Icon name="check" />{t('Check')}</button>
          <button type="button" className="quiet" onClick={() => onSubmit('')}><Icon name="question" />{t('I don’t know')}</button>
        </div>
      )}
    </form>
  )
}
