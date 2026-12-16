// Month and year picker (phase 7, feature 3): a button that opens a small panel with
// "← 2026 →" and the 12 months as a grid. Used on the Summary (next to the ← → arrows)
// and as the Month filter on the Expenses screen, where it also offers "All months" and "All of 2026".
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { currentMonth, formatMonth } from '../format'
import { texts } from '../texts'

const t = texts.monthPicker

/** What a value means as text: "" -> "All months", "2026" -> "All of 2026", "2026-11" -> "November 2026" */
function pickerLabel(value: string): string {
  if (value === '') return t.allMonths
  if (value.length === 4) return t.allOfYear(value)
  return formatMonth(value)
}

type Props = {
  value: string // "2026-11"; on Expenses also "2026" (a whole year) or "" (all months)
  months: string[] // months that have expenses, e.g. ["2026-11", "2026-10"]
  onPick: (value: string) => void
  labelId: string // id of the visible "Month" label, read out together with the value
  withAll?: boolean // show "All months" and "All of <year>" (the Expenses filter)
  className?: string // look of the button: 'month-trigger-text' (Summary) or 'month-trigger-field' (Expenses)
  children?: ReactNode // what the button shows; the value as text if left out
}

export function MonthPicker({ value, months, onPick, labelId, withAll = false, className, children }: Props) {
  const [open, setOpen] = useState(false)
  const thisYear = currentMonth().slice(0, 4)
  const [year, setYear] = useState(value.slice(0, 4) || thisYear)
  const wrapper = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const valueId = useId()
  const lastYear = String(Math.max(Number(thisYear), Number(value.slice(0, 4) || thisYear))) // no empty future years

  const close = (focusButton = true) => {
    setOpen(false)
    if (focusButton) trigger.current?.focus()
  }
  const pick = (choice: string) => {
    onPick(choice)
    close()
  }

  // Opening: show the chosen year, and put the keyboard focus on the chosen (or current) month.
  const openPanel = () => {
    const shownYear = value.slice(0, 4) || thisYear
    setYear(shownYear)
    setOpen(true)
    const focusMonth = value.length === 7 ? value : currentMonth().startsWith(shownYear) ? currentMonth() : `${shownYear}-01`
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-month="${focusMonth}"]`)?.focus())
  }

  // A click anywhere outside the panel closes it.
  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) close(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  // Keys: Escape closes; arrow keys move between months (left/right one month, up/down one row of three).
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[event.key]
    const cell = (event.target as HTMLElement).dataset.month
    if (!step || !cell) return
    event.preventDefault()
    const index = Number(cell.slice(5)) - 1 + step
    if (index < 0 || index > 11) return
    grid.current?.querySelector<HTMLElement>(`[data-month="${year}-${String(index + 1).padStart(2, '0')}"]`)?.focus()
  }

  const withExpenses = new Set(months)
  return (
    <div className="month-picker-wrap" ref={wrapper}>
      <button ref={trigger} type="button" className={className} aria-haspopup="dialog" aria-expanded={open}
        aria-labelledby={`${labelId} ${valueId}`} onClick={() => (open ? close() : openPanel())}>
        <span id={valueId} aria-live="polite">{children ?? pickerLabel(value)}</span>
        <svg className="month-chevron" width="12" height="8" viewBox="0 0 12 8" aria-hidden="true">
          <path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>

      {open && (
        <div className="month-panel" role="dialog" aria-label={t.title} onKeyDown={onKeyDown}>
          <div className="month-panel-year">
            <button type="button" className="year-button" aria-label={t.previousYear}
              onClick={() => setYear(String(Number(year) - 1))}>←</button>
            <b aria-live="polite">{year}</b>
            <button type="button" className="year-button" aria-label={t.nextYear} disabled={year >= lastYear}
              onClick={() => setYear(String(Number(year) + 1))}>→</button>
          </div>
          <div className="month-grid" ref={grid}>
            {t.shortMonths.map((short, i) => {
              const month = `${year}-${String(i + 1).padStart(2, '0')}`
              const has = withExpenses.has(month)
              const chosen = month === value
              return (
                <button key={month} type="button" data-month={month} aria-pressed={chosen}
                  className={['month-cell', has && 'has-expenses', chosen && 'is-chosen'].filter(Boolean).join(' ')}
                  aria-label={formatMonth(month) + (has ? '' : t.noExpenses)} onClick={() => pick(month)}>
                  {short}
                </button>
              )
            })}
          </div>
          {withAll && (
            <div className="month-panel-all">
              <button type="button" className={value === '' ? 'text-link is-chosen' : 'text-link'} onClick={() => pick('')}>
                {t.allMonths}
              </button>
              <button type="button" className={value === year ? 'text-link is-chosen' : 'text-link'} onClick={() => pick(year)}>
                {t.allOfYear(year)}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
