// A small guard against losing typed budgets (phase 7, feature 4).
// The budget edit mode says when it has unsaved changes; anything that would throw them away
// (another screen, another month) asks `mayLeave()` first. A reload gets the browser's own question.
import { texts } from './texts'

let unsaved = false

const onBeforeUnload = (event: BeforeUnloadEvent) => {
  event.preventDefault() // makes the browser ask "Leave site?"
}

export function setUnsaved(value: boolean) {
  if (value === unsaved) return
  unsaved = value
  if (value) window.addEventListener('beforeunload', onBeforeUnload)
  else window.removeEventListener('beforeunload', onBeforeUnload)
}

/** True if nothing is unsaved, or the person agrees to throw the changes away. */
export function mayLeave(): boolean {
  if (!unsaved) return true
  if (!window.confirm(texts.summary.unsavedQuestion)) return false
  setUnsaved(false)
  return true
}
