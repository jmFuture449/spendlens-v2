// The budget field of one category: type an amount, leave the field (or press Enter) to save.
// Checks the amount first and shows a message under the field if it isn't a euro amount.
import { useId, useState, type KeyboardEvent } from 'react'
import { api, OfflineError, type SummaryLine } from '../api'
import { centsToInput, parseEuro } from '../format'
import { texts } from '../texts'

const t = texts.summary

export type SaveState = 'idle' | 'saving' | 'error'

type Props = {
  month: string
  line: SummaryLine
  /** 'aria': label only for screen readers (table); 'visible': label shown next to the field (phone list) */
  labelled: 'aria' | 'visible'
  onState: (state: SaveState) => void
  onSaved: () => void
}

export function BudgetInput({ month, line, labelled, onState, onSaved }: Props) {
  const stored = line.limit_cents === null ? '' : centsToInput(line.limit_cents)
  const [value, setValue] = useState(stored)
  const [error, setError] = useState<string | null>(null)
  const id = useId()

  const report = (state: SaveState, message: string | null = null) => {
    setError(message)
    onState(state)
  }

  async function save() {
    if (value.trim() === stored) return report('idle') // nothing changed
    if (value.trim() === '') {
      // The backend can't remove a budget, only change it (PLAN.md), so an empty field is not allowed
      // once a budget exists.
      return line.limit_cents === null ? report('idle') : report('error', t.budgetZero)
    }
    const cents = parseEuro(value)
    if (cents === null) return report('error', t.budgetInvalid)
    if (cents === 0) return report('error', t.budgetZero)

    // Always show the amount the way it is stored: "70" becomes "70,00".
    // (Needed when the amount equals the stored one, e.g. after fixing an error:
    // then the screen has nothing new to reload, so the field must tidy itself.)
    setValue(centsToInput(cents))
    if (cents === line.limit_cents) return report('idle') // same as before: nothing to save

    report('saving')
    try {
      await api.setBudget(month, line.category_id!, cents)
      onState('idle')
      onSaved() // the screen reloads the summary, so bars and status update
    } catch (e) {
      report('error', e instanceof OfflineError ? texts.offline.title : texts.somethingWrong)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur() // leaving the field saves
    if (e.key === 'Escape') {
      setValue(stored) // undo typing
      report('idle')
    }
  }

  const input = (
    <input
      id={id}
      className={error ? 'sl-field-control budget-input budget-input-invalid' : 'sl-field-control budget-input'}
      type="text"
      inputMode="decimal"
      value={value}
      placeholder={t.noBudget}
      aria-label={labelled === 'aria' ? t.budgetFor(line.name) : undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-err` : undefined}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={onKeyDown}
    />
  )

  return (
    <span className="budget-field">
      {labelled === 'visible' ? (
        <span className="budget-field-row">
          <label htmlFor={id} className="sl-field-label">
            {t.colBudget}
          </label>
          {input}
        </span>
      ) : (
        input
      )}
      {error && (
        <span id={`${id}-err`} className="sl-field-error">
          {error}
        </span>
      )}
    </span>
  )
}
