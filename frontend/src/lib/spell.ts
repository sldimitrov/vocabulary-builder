// The letter boxes for typed answers. The first letter is given; the person types the rest.

const isLetter = (char: string) => /[\p{L}\p{N}]/u.test(char)
const plain = (char: string) => char.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** `slot` counts the letters to type. It's null for the given letter, and for spaces, hyphens and apostrophes. */
export type Box = { char: string; slot: number | null; given: boolean }

/** One array of boxes per word of the answer. */
export function boxesFor(answer: string): Box[][] {
  let slot = 0
  let started = false
  return answer.normalize('NFC').trim().split(/\s+/).map((word) =>
    [...word].map((char) => {
      if (!isLetter(char)) return { char, slot: null, given: false }
      if (!started) {
        started = true
        return { char, slot: null, given: true }
      }
      return { char, slot: slot++, given: false }
    }))
}

const slotsOf = (boxes: Box[][]) => boxes.flat().filter((box) => box.slot !== null)

/** What counts of what was typed: only letters, and no more than fit. */
export function readLetters(text: string, boxes: Box[][]): string[] {
  const slots = slotsOf(boxes)
  const letters = [...text.normalize('NFC')].filter(isLetter)
  const first = boxes.flat().find((box) => box.given)
  // Many people start with the first letter, although it's already there.
  if (first && letters[0] && plain(letters[0]) === plain(first.char) && slots[0] && plain(slots[0].char) !== plain(first.char)) letters.shift()
  return letters.slice(0, slots.length)
}

export const isFull = (letters: string[], boxes: Box[][]) => letters.length === slotsOf(boxes).length

/** The whole answer as it was spelled, which is what gets checked. */
export const spelled = (letters: string[], boxes: Box[][]) =>
  boxes.map((word) => word.map((box) => (box.slot === null ? box.char : (letters[box.slot] ?? ''))).join('')).join(' ')

export const isRightLetter = (letter: string | undefined, box: Box) => letter !== undefined && plain(letter) === plain(box.char)
