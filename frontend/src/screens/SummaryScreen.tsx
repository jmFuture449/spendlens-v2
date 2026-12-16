// Screen 01: the monthly summary. Month picker, three key figures, and the budget per category.
// Designs: "01 Summary", "Summary · empty month + budget error" and "Summary · loading" on the canvas.
import { useCallback, useEffect, useState } from 'react'
import { api, OfflineError, type Expense, type MonthSummary, type SummaryLine } from '../api'
import { BudgetInput, type SaveState } from '../components/BudgetInput'
import { MonthPicker } from '../components/MonthPicker'
import { CategoryTag, OfflineNotice, PageHeader } from '../components/ui'
import { monthsOf } from '../expenseView'
import { currentMonth, formatEuro, formatMonth, shiftMonth } from '../format'
import { texts, type ScreenId } from '../texts'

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
    setLoad({ state: 'loading' })
    if (month !== null) setMonth(shiftMonth(month, step))
  }
  const pickMonth = (picked: string) => {
    if (picked === month) return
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
function lineStatus(line: SummaryLine, save: SaveState) {
  if (save === 'saving') return { text: t.saving, over: false }
  if (save === 'error') return { text: t.notSaved, over: true }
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

function BudgetSection({ summary, month, onSaved }: { summary: MonthSummary; month: string; onSaved: () => void }) {
  // Remember which rows are saving or failed, so the Status column can say so.
  const [saveStates, setSaveStates] = useState<Record<number, SaveState>>({})
  const setSave = (id: number, state: SaveState) => setSaveStates((s) => ({ ...s, [id]: state }))

  // A fresh month starts with clean save states.
  const [shownMonth, setShownMonth] = useState(month)
  if (shownMonth !== month) {
    setShownMonth(month)
    setSaveStates({})
  }

  const budgetInput = (line: SummaryLine, labelled: 'aria' | 'visible') =>
    line.category_id === null ? null : (
      <BudgetInput
        // a new key when the saved budget changes, so the field shows the stored value
        key={`${month}-${line.category_id}-${line.limit_cents}`}
        month={month}
        line={line}
        labelled={labelled}
        onState={(state) => setSave(line.category_id!, state)}
        onSaved={onSaved}
      />
    )

  return (
    <section className="budgets" aria-labelledby="bud-h">
      <div className="section-head">
        <h2 id="bud-h">{t.budgetsTitle}</h2>
        <p className="small-muted">{t.budgetsHint}</p>
      </div>

      {/* Phone: one block per category */}
      <ul className="phone-list budget-list" aria-label={t.budgetsTitle}>
        {summary.categories.map((line) => {
          const status = lineStatus(line, saveStates[line.category_id ?? -1])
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
                {budgetInput(line, 'visible') ?? <span className="small-muted">—</span>}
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
        <table className="sl-table budget-table">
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
              const status = lineStatus(line, saveStates[line.category_id ?? -1])
              const none = line.category_id === null
              return (
                <tr key={line.category_id ?? 'none'}>
                  <th scope="row" className={none ? 'row-muted' : undefined}>
                    <CategoryTag name={none ? null : line.name} />
                  </th>
                  <td>{!none && <Bar line={line} />}</td>
                  <td className={line.over_budget ? 'sl-amount amount-over' : 'sl-amount'}>{formatEuro(line.spent_cents)}</td>
                  <td className="sl-amount">{budgetInput(line, 'aria') ?? <span className="muted">—</span>}</td>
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
