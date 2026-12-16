// Screen 01: the monthly summary. Month picker, three key figures, and the budget per category.
// Designs: "01 Summary", "Summary · empty month + budget error" and "Summary · loading" on the canvas.
import { useCallback, useEffect, useState } from 'react'
import { api, OfflineError, type Expense, type MonthSummary, type SummaryLine } from '../api'
import { MonthPicker } from '../components/MonthPicker'
import { Button, CategoryTag, OfflineNotice, PageHeader } from '../components/ui'
import { monthsOf } from '../expenseView'
import { centsToInput, currentMonth, formatEuro, formatMonth, parseEuro, shiftMonth } from '../format'
import { texts, type ScreenId } from '../texts'
import { mayLeave, setUnsaved } from '../unsavedChanges'

const t = texts.summary

type Data = { summary: MonthSummary; expenses: Expense[] }
type Load = { state: 'loading' } | { state: 'offline' } | { state: 'error' } | { state: 'ready'; data: Data }

/** The month shown, kept outside the screen so it stays while the app is open (also when you visit
 *  another screen and come back). Reloading the page starts fresh. */
let savedMonth: string | null = null

export function SummaryScreen({ onNavigate }: { onNavigate: (screen: ScreenId) => void }) {
  // null until we know which month to open: the newest month with expenses, else today's month
  const [month, setMonthState] = useState<string | null>(savedMonth)
  const setMonth = (next: string) => {
    savedMonth = next
    setMonthState(next)
  }
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [reloadCount, setReloadCount] = useState(0)
  const [knownMonths, setKnownMonths] = useState<string[]>([]) // months with expenses, marked in the picker

  // Fetch the summary and the expenses (for the counts) whenever the month changes.
  // `quiet` reloads (after saving a budget) keep the old figures on screen instead of grey blocks.
  // First visit: find the newest month that has expenses. If that fails (e.g. offline),
  // use today's month; the summary request below then shows the offline notice.
  useEffect(() => {
    if (month !== null) return
    let cancelled = false
    api
      .expenses()
      .then((list) => !cancelled && setMonth(monthsOf(list)[0] ?? currentMonth()))
      .catch(() => !cancelled && setMonth(currentMonth()))
    return () => {
      cancelled = true
    }
  }, [month])

  useEffect(() => {
    if (month === null) return
    let cancelled = false // ignore answers for a month the user has already left
    Promise.all([api.summary(month), api.expenses()])
      .then(([summary, expenses]) => {
        if (cancelled) return
        setLoad({ state: 'ready', data: { summary, expenses } })
        setKnownMonths(monthsOf(expenses))
      })
      .catch((error) => !cancelled && setLoad({ state: error instanceof OfflineError ? 'offline' : 'error' }))
    return () => {
      cancelled = true
    }
  }, [month, reloadCount])

  const changeMonth = (step: number) => {
    if (!mayLeave()) return // unsaved budgets: the person chose to stay
    setLoad({ state: 'loading' })
    if (month !== null) setMonth(shiftMonth(month, step))
  }
  const pickMonth = (picked: string) => {
    if (picked === month || !mayLeave()) return
    setLoad({ state: 'loading' })
    setMonth(picked)
  }
  const retry = () => {
    setLoad({ state: 'loading' })
    setReloadCount((n) => n + 1)
  }
  const refreshQuietly = useCallback(() => setReloadCount((n) => n + 1), [])

  const monthLabel = month === null ? '' : formatMonth(month) // "November 2026"
  const monthName = monthLabel.split(' ')[0] // "November"

  return (
    <>
      <PageHeader title={texts.screens.summary.title}>
        {month !== null && <MonthNavigator month={month} label={monthLabel} months={knownMonths} onStep={changeMonth} onPick={pickMonth} />}
      </PageHeader>

      {load.state === 'offline' && <OfflineNotice onRetry={retry} />}
      {load.state === 'error' && <p role="alert" className="ruled">{texts.somethingWrong}</p>}
      {load.state === 'loading' && (
        <LoadingSummary label={month === null ? t.loadingStart : t.loading(monthLabel)} monthName={monthName} />
      )}
      {load.state === 'ready' && month !== null && (
        <ReadySummary data={load.data} month={month} monthName={monthName} onNavigate={onNavigate} onSaved={refreshQuietly} />
      )}
    </>
  )
}

/** ← and → step one month; the month name in between opens the month and year picker */
function MonthNavigator({ month, label, months, onStep, onPick }: {
  month: string
  label: string
  months: string[]
  onStep: (step: number) => void
  onPick: (month: string) => void
}) {
  return (
    <div className="month-picker">
      <span className="sl-field-label" id="month-label">
        {t.month}
      </span>
      <div>
        <button className="square-button" type="button" aria-label={t.previousMonth} onClick={() => onStep(-1)}>
          ←
        </button>
        <MonthPicker value={month} months={months} onPick={onPick} labelId="month-label" className="month-trigger-text">
          {label}
        </MonthPicker>
        <button className="square-button" type="button" aria-label={t.nextMonth} onClick={() => onStep(1)}>
          →
        </button>
      </div>
    </div>
  )
}

function ReadySummary({
  data,
  month,
  monthName,
  onNavigate,
  onSaved,
}: {
  data: Data
  month: string
  monthName: string
  onNavigate: (screen: ScreenId) => void
  onSaved: () => void
}) {
  const { summary, expenses } = data
  const inMonth = expenses.filter((e) => e.date.startsWith(month))
  const uncategorized = summary.categories.find((c) => c.category_id === null)
  const withBudget = summary.categories.filter((c) => c.limit_cents !== null)
  const over = summary.categories.filter((c) => c.over_budget)

  return (
    <>
      {inMonth.length === 0 ? (
        <section className="ruled empty-month" aria-labelledby="empty-h">
          <h2 id="empty-h">{t.emptyTitle(monthName)}</h2>
          <p>{t.emptyText(monthName)}</p>
          <div className="text-links">
            <button type="button" className="text-link" onClick={() => onNavigate('expenses')}>
              {t.addExpense}
            </button>
            <button type="button" className="text-link" onClick={() => onNavigate('import')}>
              {t.importStatement}
            </button>
          </div>
        </section>
      ) : (
        <div className="ruled">
          <div className="sl-stats">
            <Stat label={t.spentIn(monthName)} value={formatEuro(summary.total_cents)} note={t.expenses(inMonth.length)} />
            <Stat
              label={t.overBudget}
              value={withBudget.length ? t.overOf(over.length, withBudget.length) : '—'}
              note={!withBudget.length ? t.noBudgets : over.length ? over.map((c) => c.name).join(', ') : t.allWithin}
              tone={over.length ? 'negative' : withBudget.length ? 'positive' : undefined}
            />
            <Stat
              label={t.uncategorized}
              value={formatEuro(uncategorized?.spent_cents ?? 0)}
              note={
                uncategorized
                  ? t.uncategorizedNote(inMonth.filter((e) => e.category_id === null).length)
                  : t.allCategorized
              }
            />
          </div>
        </div>
      )}
      <BudgetSection summary={summary} month={month} onSaved={onSaved} />
    </>
  )
}

function Stat(props: { label: string; value: string; note: string; tone?: 'positive' | 'negative' }) {
  return (
    <div className="sl-stat">
      <div className="sl-stat-label">{props.label}</div>
      <div className="sl-stat-value">{props.value}</div>
      <div className={props.tone ? `sl-stat-note sl-tone-${props.tone}` : 'sl-stat-note'}>{props.note}</div>
    </div>
  )
}

/** Status text and colour for one category line */
function lineStatus(line: SummaryLine, notSaved: boolean) {
  if (notSaved) return { text: t.notSaved, over: true }
  if (line.category_id === null) return { text: t.notInBudget, over: false }
  if (line.limit_cents === null) return { text: t.noBudgetSet, over: false }
  if (line.over_budget) return { text: t.overBy(formatEuro(line.spent_cents - line.limit_cents)), over: true }
  return { text: t.left(formatEuro(line.limit_cents - line.spent_cents)), over: false }
}

/** How full the bar is, 0–100 */
function barWidth(line: SummaryLine): number {
  if (!line.limit_cents) return 0
  return Math.min(100, (line.spent_cents / line.limit_cents) * 100)
}

function Bar({ line }: { line: SummaryLine }) {
  return (
    <div className="track" aria-hidden="true">
      {line.limit_cents !== null && (
        <div className={line.over_budget ? 'fill fill-over' : 'fill'} style={{ width: `${barWidth(line)}%` }} />
      )}
    </div>
  )
}

/** After the screen changes, focus the first *visible* match (the table and the phone list both exist). */
function focusLater(selector: string) {
  requestAnimationFrame(() => {
    const visible = [...document.querySelectorAll<HTMLElement>(selector)].find((el) => el.offsetParent !== null)
    visible?.focus()
  })
}

/** The budget table. Budgets are plain text; "Edit budgets" turns them all into fields (phase 7, feature 4). */
function BudgetSection({ summary, month, onSaved }: { summary: MonthSummary; month: string; onSaved: () => void }) {
  const [editing, setEditing] = useState(false)
  const [drafts, setDrafts] = useState<Record<number, string>>({}) // what is typed, per category id
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [failed, setFailed] = useState<number[]>([]) // category ids whose save failed
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('') // "Budgets saved." or what went wrong

  // Another month starts outside edit mode (leaving was already confirmed, see mayLeave).
  const [shownMonth, setShownMonth] = useState(month)
  if (shownMonth !== month) {
    setShownMonth(month)
    setEditing(false)
    setErrors({})
    setFailed([])
    setMessage('')
  }

  const lines = summary.categories.filter((l) => l.category_id !== null)
  const stored = (l: SummaryLine) => (l.limit_cents === null ? '' : centsToInput(l.limit_cents))
  const draftOf = (l: SummaryLine) => drafts[l.category_id!] ?? stored(l)
  const changed = editing && lines.some((l) => draftOf(l).trim() !== stored(l))

  // Tell the guard whether there is something to lose; leaving the screen clears it.
  useEffect(() => setUnsaved(changed), [changed])
  useEffect(() => () => setUnsaved(false), [])

  const startEdit = () => {
    setDrafts(Object.fromEntries(lines.map((l) => [l.category_id!, stored(l)])))
    setErrors({})
    setFailed([])
    setMessage('')
    setEditing(true)
    focusLater('.budgets .budget-input')
  }
  const stopEdit = (note = '') => {
    setEditing(false)
    setErrors({})
    setFailed([])
    setMessage(note)
    setUnsaved(false)
    focusLater('[data-edit-budgets]')
  }

  async function save() {
    // 1. Check every amount first: one wrong amount means nothing is saved.
    const found: Record<number, string> = {}
    const toSave: { id: number; cents: number }[] = []
    for (const l of lines) {
      const id = l.category_id!
      const text = draftOf(l).trim()
      if (text === stored(l)) continue
      if (text === '') {
        // The backend can't remove a budget, only change it, so an empty field is refused once one exists.
        if (l.limit_cents !== null) found[id] = t.budgetZero
        continue
      }
      const cents = parseEuro(text)
      if (cents === null) found[id] = t.budgetInvalid
      else if (cents === 0) found[id] = t.budgetZero
      else if (cents !== l.limit_cents) toSave.push({ id, cents })
    }
    setErrors(found)
    if (Object.keys(found).length > 0) {
      focusLater('.budgets [aria-invalid="true"]') // jump to the first field to fix
      return
    }
    if (toSave.length === 0) return stopEdit()

    // 2. One request per changed budget, all at once. If some fail, the others are still saved.
    setBusy(true)
    const results = await Promise.allSettled(toSave.map((b) => api.setBudget(month, b.id, b.cents)))
    setBusy(false)
    onSaved() // reload the summary, so bars and status show the new budgets
    const failedIds = toSave.filter((_, i) => results[i].status === 'rejected').map((b) => b.id)
    if (failedIds.length === 0) return stopEdit(t.budgetsSaved)
    // Show saved amounts tidied ("70" -> "70,00"); keep the failed ones as typed, to try again.
    setDrafts((d) => ({ ...d, ...Object.fromEntries(toSave.filter((b) => !failedIds.includes(b.id)).map((b) => [b.id, centsToInput(b.cents)])) }))
    setFailed(failedIds)
    const offline = results.some((res) => res.status === 'rejected' && res.reason instanceof OfflineError)
    setMessage(offline ? `${t.budgetsNotSaved(failedIds.length)} ${texts.offline.title}` : t.budgetsNotSaved(failedIds.length))
  }

  /** The Budget cell: plain text, or a field in edit mode */
  const budgetCell = (line: SummaryLine, labelled: 'aria' | 'visible') => {
    if (line.category_id === null) return null
    const id = line.category_id
    if (!editing) {
      return line.limit_cents === null ? <span className="muted">{t.noBudget}</span> : <span>{formatEuro(line.limit_cents)}</span>
    }
    const error = errors[id]
    const fieldId = `budget-${labelled}-${id}`
    const input = (
      <input
        id={fieldId}
        className={error ? 'sl-field-control budget-input budget-input-invalid' : 'sl-field-control budget-input'}
        type="text"
        inputMode="decimal"
        value={draftOf(line)}
        placeholder={t.noBudget}
        aria-label={labelled === 'aria' ? t.budgetFor(line.name) : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-err` : undefined}
        onChange={(e) => setDrafts((d) => ({ ...d, [id]: e.target.value }))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save()
          if (e.key === 'Escape') stopEdit()
        }}
      />
    )
    return (
      <span className="budget-field">
        {labelled === 'visible' ? (
          <span className="budget-field-row">
            <label htmlFor={fieldId} className="sl-field-label">{t.colBudget}</label>
            {input}
          </span>
        ) : (
          input
        )}
        {error && <span id={`${fieldId}-err`} className="sl-field-error">{error}</span>}
      </span>
    )
  }

  return (
    <section className="budgets" aria-labelledby="bud-h">
      <div className="section-head budgets-head">
        <h2 id="bud-h">{t.budgetsTitle}</h2>
        <div className="budgets-actions">
          {editing ? (
            <>
              <span className="small-muted">{t.budgetsHint}</span>
              <Button onClick={save} disabled={busy}>{busy ? t.saving : t.saveBudgets}</Button>
              <Button variant="link" onClick={() => stopEdit()} disabled={busy}>{t.cancel}</Button>
            </>
          ) : (
            <Button variant="secondary" onClick={startEdit} data-edit-budgets="">{t.editBudgets}</Button>
          )}
        </div>
      </div>
      <p role="status" className={failed.length ? 'budgets-message status-over' : 'budgets-message small-muted'}>{message}</p>

      {/* Phone: one block per category */}
      <ul className="phone-list budget-list" aria-label={t.budgetsTitle}>
        {summary.categories.map((line) => {
          const status = lineStatus(line, failed.includes(line.category_id ?? -1))
          return (
            <li key={line.category_id ?? 'none'}>
              <div className="row-between">
                <CategoryTag name={line.category_id === null ? null : line.name} />
                <span className={status.over ? 'status status-over' : 'status'}>{status.text}</span>
              </div>
              {line.category_id !== null && <Bar line={line} />}
              <div className="row-between row-top">
                <span className={line.over_budget ? 'amount amount-over' : 'amount'}>
                  {formatEuro(line.spent_cents)} <span className="muted-normal">{t.spent}</span>
                </span>
                {budgetCell(line, 'visible') ?? <span className="small-muted">—</span>}
              </div>
            </li>
          )
        })}
        <li className="list-total">
          <span>{t.totalSpent}</span>
          <span className="amount">{formatEuro(summary.total_cents)}</span>
        </li>
      </ul>

      {/* Desktop: a table */}
      <div className="desktop-table">
        <table className={editing ? 'sl-table budget-table is-editing' : 'sl-table budget-table'}>
          <thead>
            <tr>
              <th scope="col" style={{ width: '20%' }}>{t.colCategory}</th>
              <th scope="col" style={{ width: '24%' }}>
                <span className="visually-hidden">{t.colBar}</span>
              </th>
              <th scope="col" className="sl-amount" style={{ width: '15%' }}>{t.colSpent}</th>
              <th scope="col" className="sl-amount" style={{ width: '17%' }}>{t.colBudget}</th>
              <th scope="col" className="sl-amount" style={{ width: '24%' }}>{t.colStatus}</th>
            </tr>
          </thead>
          <tbody>
            {summary.categories.map((line) => {
              const status = lineStatus(line, failed.includes(line.category_id ?? -1))
              const none = line.category_id === null
              return (
                <tr key={line.category_id ?? 'none'}>
                  <th scope="row" className={none ? 'row-muted' : undefined}>
                    <CategoryTag name={none ? null : line.name} />
                  </th>
                  <td>{!none && <Bar line={line} />}</td>
                  <td className={line.over_budget ? 'sl-amount amount-over' : 'sl-amount'}>{formatEuro(line.spent_cents)}</td>
                  <td className="sl-amount">{budgetCell(line, 'aria') ?? <span className="muted">—</span>}</td>
                  <td className={status.over ? 'sl-amount status-over' : 'sl-amount muted'}>{status.text}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>{t.total}</td>
              <td />
              <td className="sl-amount">{formatEuro(summary.total_cents)}</td>
              <td />
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="small-muted">{t.budgetFootnote}</p>
    </section>
  )
}

/** Grey blocks where the figures will be, plus a status line for screen readers */
function LoadingSummary({ label, monthName }: { label: string; monthName: string }) {
  const block = (width: number, height = 14) => <span className="placeholder" style={{ width, height }} />
  return (
    <>
      <p role="status" className="ruled loading-line">
        {label}
      </p>
      <div className="sl-stats" aria-hidden="true">
        {[t.spentIn(monthName), t.overBudget, t.uncategorized].map((label) => (
          <div className="sl-stat" key={label}>
            <div className="sl-stat-label">{label}</div>
            <div className="placeholder-value">{block(160, 44)}</div>
            <div className="sl-stat-note">{block(120, 12)}</div>
          </div>
        ))}
      </div>
      <section className="budgets" aria-busy="true" aria-label={t.budgetsTitle}>
        <h2>{t.budgetsTitle}</h2>
        <ul className="phone-list budget-list" aria-hidden="true">
          {[96, 88, 72, 80, 64, 56, 88].map((w, i) => (
            <li key={i}>
              <div className="row-between">{block(w)}{block(88)}</div>
              <div className="track" />
              <div className="row-between">{block(96)}{block(110, 42)}</div>
            </li>
          ))}
        </ul>
        <div className="desktop-table" aria-hidden="true">
          <table className="sl-table budget-table">
            <tbody>
              {[96, 88, 72, 80, 64, 56, 88].map((w, i) => (
                <tr key={i}>
                  <td style={{ width: '20%' }}>{block(w)}</td>
                  <td style={{ width: '24%' }}><div className="track" /></td>
                  <td className="sl-amount" style={{ width: '15%' }}><span className="inline-block">{block(72)}</span></td>
                  <td className="sl-amount" style={{ width: '17%' }}><span className="inline-block">{block(110, 42)}</span></td>
                  <td className="sl-amount" style={{ width: '24%' }}><span className="inline-block">{block(96)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
