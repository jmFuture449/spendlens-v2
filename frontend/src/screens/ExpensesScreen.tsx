// Screen 02: every expense. A form to add one, and the list with edit and delete,
// filters (month, category, search) and sorting (phase 7, feature 3).
// Designs: "02 Expenses", "Expenses · no expenses yet", "Expenses · form errors + delete"
// and "Server not reachable" on the canvas.
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { api, OfflineError, type Category, type Expense } from '../api'
import { MonthPicker } from '../components/MonthPicker'
import { Button, CategoryTag, Field, OfflineNotice, PageHeader } from '../components/ui'
import { checkDraft, draftFromExpense, emptyDraft, type Draft, type DraftErrors } from '../expenseDraft'
import {
  hasFilters, loadView, matches, monthsOf, nextSort, noFilters, saveView, sortExpenses, splitMatches,
  type Filters, type SortKey, type View,
} from '../expenseView'
import { formatDate, formatEuro } from '../format'
import { texts, type ScreenId } from '../texts'

const t = texts.expenses

type Load = { state: 'loading' } | { state: 'offline' } | { state: 'error' } | { state: 'ready' }

/** After the screen changes, put keyboard focus on the first *visible* element that matches
 *  (the table and the phone list both exist; CSS hides one of them). */
function focusLater(selector: string) {
  requestAnimationFrame(() => {
    const visible = [...document.querySelectorAll<HTMLElement>(selector)].find((el) => el.offsetParent !== null)
    visible?.focus()
  })
}

export function ExpensesScreen({ onNavigate }: { onNavigate: (screen: ScreenId) => void }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [categories, setCategories] = useState<Category[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [announcement, setAnnouncement] = useState('') // read out by screen readers
  const [reloadCount, setReloadCount] = useState(0)
  const [view, setViewState] = useState<View>(loadView) // filters and sort, kept while the app is open
  const [hiddenNote, setHiddenNote] = useState('') // "Added: … It's hidden by your filters."

  const setView = (next: View) => {
    saveView(next)
    setViewState(next)
    setHiddenNote('')
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([api.categories(), api.expenses()])
      .then(([cats, list]) => {
        if (cancelled) return
        setCategories(cats)
        setExpenses(list)
        setLoad({ state: 'ready' })
      })
      .catch((error) => !cancelled && setLoad({ state: error instanceof OfflineError ? 'offline' : 'error' }))
    return () => {
      cancelled = true
    }
  }, [reloadCount])

  const retry = () => {
    setLoad({ state: 'loading' })
    setReloadCount((n) => n + 1)
  }

  /** Every failed save/delete ends up here: offline gets the big notice, anything else a short message */
  const onFailure = useCallback((error: unknown) => {
    if (error instanceof OfflineError) setLoad({ state: 'offline' })
    else setAnnouncement(texts.somethingWrong)
  }, [])

  const offline = load.state === 'offline'

  return (
    <>
      <PageHeader title={texts.screens.expenses.title} />
      {offline && <OfflineNotice onRetry={retry} />}
      {load.state === 'error' && <p role="alert" className="ruled">{texts.somethingWrong}</p>}

      <AddForm
        categories={categories}
        disabled={load.state !== 'ready'}
        onAdded={(expense) => {
          setExpenses((list) => [expense, ...list]) // the list sorts itself when it is shown
          if (matches(expense, view.filters)) {
            setHiddenNote('')
            setAnnouncement(t.added(expense.description))
          } else {
            setHiddenNote(`${t.added(expense.description)}. ${t.hiddenByFilters}`)
          }
        }}
        onFailure={onFailure}
      />

      <p className="visually-hidden" role="status">
        {announcement}
      </p>

      {load.state === 'loading' && <LoadingList />}
      {load.state === 'ready' &&
        (expenses.length === 0 ? (
          <section className="ruled-strong empty-list" aria-labelledby="list-h">
            <h2 id="list-h">{t.emptyTitle}</h2>
            <p>{t.emptyText}</p>
            <div className="text-links">
              <button type="button" className="text-link" onClick={() => onNavigate('import')}>
                {t.importStatement}
              </button>
            </div>
          </section>
        ) : (
          <ExpenseList
            expenses={expenses}
            categories={categories}
            view={view}
            onViewChange={setView}
            hiddenNote={hiddenNote}
            onUpdated={(expense) => {
              setExpenses((list) => list.map((e) => (e.id === expense.id ? expense : e)))
              setHiddenNote(matches(expense, view.filters) ? '' : t.savedHidden(expense.description))
            }}
            onDeleted={(expense) => {
              setExpenses((list) => list.filter((e) => e.id !== expense.id))
              setAnnouncement(t.deleted(expense.description))
            }}
            onFailure={onFailure}
          />
        ))}
    </>
  )
}

/** The category choices for a select field: Uncategorized first, then A–Z as the backend sends them */
const categoryOptions = (categories: Category[]) => [
  { value: '', label: t.noCategory },
  ...categories.map((c) => ({ value: String(c.id), label: c.name })),
]

function AddForm({
  categories,
  disabled,
  onAdded,
  onFailure,
}: {
  categories: Category[]
  disabled: boolean
  onAdded: (expense: Expense) => void
  onFailure: (error: unknown) => void
}) {
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [busy, setBusy] = useState(false)

  const set = (field: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [field]: value }))

  async function submit(event: FormEvent) {
    event.preventDefault() // stay on the page instead of the browser's own form sending
    const checked = checkDraft(draft)
    if (checked.errors) {
      setErrors(checked.errors)
      focusLater('.add-form [aria-invalid="true"]') // jump to the first field to fix
      return
    }
    setErrors({})
    setBusy(true)
    try {
      onAdded(await api.addExpense(checked.data))
      // Keep the date and category (often several expenses from one day), clear the rest.
      setDraft((d) => ({ ...emptyDraft(d.categoryId), date: d.date }))
      focusLater('.add-form input[name="description"]')
    } catch (error) {
      onFailure(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={disabled ? 'ruled add-section is-disabled' : 'ruled add-section'} aria-labelledby="add-h">
      <h2 id="add-h">{t.addTitle}</h2>
      <form className="add-form" onSubmit={submit} noValidate>
        <Field className="f-date" label={t.date} hint={t.dateHint} name="date" error={errors.date}
          value={draft.date} onValueChange={set('date')} disabled={disabled} />
        <Field className="f-description" label={t.description} placeholder={t.descriptionPlaceholder} name="description"
          error={errors.description} value={draft.description} onValueChange={set('description')} disabled={disabled} />
        <Field className="f-category" label={t.category} options={categoryOptions(categories)}
          value={draft.categoryId} onValueChange={set('categoryId')} disabled={disabled} />
        <Field className="f-amount" label={t.amount} placeholder="12,50" hint={t.amountHint} inputMode="decimal" name="amount"
          error={errors.amount} value={draft.amount} onValueChange={set('amount')} disabled={disabled} />
        <div className="f-submit">
          <Button type="submit" disabled={disabled || busy}>
            {busy ? t.adding : t.add}
          </Button>
        </div>
      </form>
    </section>
  )
}

type ListProps = {
  expenses: Expense[]
  categories: Category[]
  view: View
  onViewChange: (view: View) => void
  hiddenNote: string
  onUpdated: (expense: Expense) => void
  onDeleted: (expense: Expense) => void
  onFailure: (error: unknown) => void
}

function ExpenseList({ expenses, categories, view, onViewChange, hiddenNote, onUpdated, onDeleted, onFailure }: ListProps) {
  // Only one row can be edited or asked about at a time.
  const [editingId, setEditingId] = useState<number | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [confirmingId, setConfirmingId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)

  const names = new Map(categories.map((c) => [c.id, c.name]))
  const categoryName = (e: Expense) => (e.category_id === null ? null : (names.get(e.category_id) ?? null))

  // What is shown: only the expenses that pass the filters, in the chosen order.
  const shown = sortExpenses(expenses.filter((e) => matches(e, view.filters)), view.sort, categoryName)
  const total = shown.reduce((sum, e) => sum + e.amount_cents, 0)
  const filtered = hasFilters(view.filters)
  const order = t.order[`${view.sort.key}-${view.sort.direction}`]
  const setFilters = (change: Partial<Filters>) => onViewChange({ ...view, filters: { ...view.filters, ...change } })
  const clearFilters = () => {
    onViewChange({ ...view, filters: noFilters })
    focusLater('.filter-bar .f-month button')
  }
  const sortBy = (key: SortKey) => onViewChange({ ...view, sort: nextSort(view.sort, key) })
  const describe = (e: Expense) =>
    splitMatches(e.description, view.filters.search).map((piece, i) =>
      piece.match ? <mark key={i} className="search-match">{piece.text}</mark> : piece.text,
    )

  /** A column heading that sorts when clicked. aria-sort tells screen readers the current order. */
  const sortHeading = (key: SortKey, label: string, width: string, className?: string) => {
    const active = view.sort.key === key
    const up = view.sort.direction === 'asc'
    return (
      <th scope="col" className={className} style={{ width }}
        aria-sort={active ? (up ? 'ascending' : 'descending') : undefined}>
        <button type="button" className={active ? 'sort-button is-active' : 'sort-button'} onClick={() => sortBy(key)}>
          {label}
          <span className="sort-arrow" aria-hidden="true">{active ? (up ? '↑' : '↓') : ''}</span>
        </button>
      </th>
    )
  }
  const set = (field: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [field]: value }))

  const startEdit = (expense: Expense) => {
    setConfirmingId(null)
    setEditingId(expense.id)
    setDraft(draftFromExpense(expense))
    setErrors({})
    focusLater('[data-edit-first]')
  }
  const stopEdit = (id: number) => {
    setEditingId(null)
    focusLater(`[data-edit-button="${id}"]`) // back to the row's Edit button
  }
  const askDelete = (expense: Expense) => {
    setEditingId(null)
    setConfirmingId(expense.id)
    focusLater('[data-keep]') // "Keep" is the safe choice, so it gets the focus
  }
  const keep = (id: number) => {
    setConfirmingId(null)
    focusLater(`[data-delete-button="${id}"]`)
  }

  async function save(expense: Expense) {
    const checked = checkDraft(draft)
    if (checked.errors) {
      setErrors(checked.errors)
      focusLater('.editing [aria-invalid="true"]')
      return
    }
    setBusy(true)
    try {
      onUpdated(await api.updateExpense(expense.id, checked.data))
      stopEdit(expense.id)
    } catch (error) {
      onFailure(error)
    } finally {
      setBusy(false)
    }
  }

  async function remove(expense: Expense) {
    setBusy(true)
    try {
      await api.deleteExpense(expense.id)
      setConfirmingId(null)
      onDeleted(expense)
      focusLater('#list-h')
    } catch (error) {
      onFailure(error)
    } finally {
      setBusy(false)
    }
  }

  const options = categoryOptions(categories)

  return (
    <section className="expense-section" aria-labelledby="list-h">
      <div className="section-head">
        <h2 id="list-h" tabIndex={-1}>{t.listTitle}</h2>
        <p className="small-muted amount list-meta">
          {filtered
            ? t.listMetaFiltered(shown.length, expenses.length, formatEuro(total), order)
            : t.listMeta(expenses.length, formatEuro(total), order)}
        </p>
      </div>

      <FilterBar expenses={expenses} categories={categories} view={view} filtered={filtered}
        onFilters={setFilters} onSort={(sort) => onViewChange({ ...view, sort })} onClear={clearFilters} />

      {hiddenNote && <p role="status" className="hidden-note">{hiddenNote}</p>}

      {shown.length === 0 && (
        <div className="no-match">
          <p className="strong">{t.noMatchTitle}</p>
          <p>
            <button type="button" className="text-link" onClick={clearFilters}>{t.clearFilters}</button>
            {t.noMatchText(expenses.length)}
          </p>
        </div>
      )}

      {/* Phone: one block per expense */}
      {shown.length > 0 && <ul className="phone-list expense-list" aria-label={t.listTitle}>
        {shown.map((e) => {
          if (e.id === editingId) {
            return (
              <li key={e.id} className="editing">
                <span className="editing-label">{t.editing}</span>
                <Field label={t.description} value={draft.description} onValueChange={set('description')}
                  error={errors.description} data-edit-first="" />
                <div className="two-columns">
                  <Field label={t.date} value={draft.date} onValueChange={set('date')} error={errors.date} />
                  <Field label={t.amount} value={draft.amount} onValueChange={set('amount')} error={errors.amount} inputMode="decimal" />
                </div>
                <Field label={t.category} options={options} value={draft.categoryId} onValueChange={set('categoryId')} />
                <div className="button-row">
                  <Button onClick={() => save(e)} disabled={busy}>{busy ? t.saving : t.save}</Button>
                  <Button variant="secondary" onClick={() => stopEdit(e.id)}>{t.cancel}</Button>
                </div>
              </li>
            )
          }
          const confirming = e.id === confirmingId
          return (
            <li key={e.id} className={confirming ? 'confirming' : undefined}>
              <div className="row-between row-baseline">
                <span className="expense-description">{describe(e)}</span>
                <span className="amount strong">{formatEuro(e.amount_cents)}</span>
              </div>
              <div className="expense-meta">
                <span className="amount">{formatDate(e.date)}</span>
                <CategoryTag name={categoryName(e)} />
              </div>
              {confirming ? (
                <div className="confirm-block">
                  <span role="alert" className="strong">{t.deleteQuestion}</span>
                  <div className="button-row">
                    <Button variant="danger-solid" onClick={() => remove(e)} disabled={busy}>{t.delete}</Button>
                    <Button variant="secondary" onClick={() => keep(e.id)} data-keep="">{t.keep}</Button>
                  </div>
                </div>
              ) : (
                <div className="row-actions">
                  <Button variant="link" onClick={() => startEdit(e)} aria-label={t.editLabel(e.description)}
                    data-edit-button={e.id}>{t.edit}</Button>
                  <Button variant="danger" onClick={() => askDelete(e)} aria-label={t.deleteLabel(e.description)}
                    data-delete-button={e.id}>{t.delete}</Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>}

      {/* Desktop: a table */}
      {shown.length > 0 && <div className="desktop-table">
        <table className="sl-table expense-table">
          <thead>
            <tr>
              {sortHeading('date', t.date, '16%')}
              {sortHeading('description', t.description, '31%')}
              {sortHeading('category', t.category, '18%')}
              {sortHeading('amount', t.amountShort, '15%', 'sl-amount')}
              <th scope="col" className="sl-actions" style={{ width: '20%' }}>
                <span className="visually-hidden">{t.actions}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => {
              if (e.id === editingId) {
                return (
                  <tr key={e.id} className="editing">
                    <td><CellInput label={t.date} value={draft.date} onChange={set('date')} error={errors.date} first /></td>
                    <td><CellInput label={t.description} value={draft.description} onChange={set('description')} error={errors.description} /></td>
                    <td>
                      <select className="sl-field-control cell-control" aria-label={t.category} value={draft.categoryId}
                        onChange={(ev) => set('categoryId')(ev.target.value)}>
                        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </td>
                    <td className="sl-amount">
                      <CellInput label={t.amountAria} value={draft.amount} onChange={set('amount')} error={errors.amount} alignRight />
                    </td>
                    <td className="sl-actions">
                      <Button variant="link" onClick={() => save(e)} disabled={busy}><b>{busy ? t.saving : t.save}</b></Button>
                      <Button variant="link" onClick={() => stopEdit(e.id)}>{t.cancel}</Button>
                    </td>
                  </tr>
                )
              }
              const confirming = e.id === confirmingId
              return (
                <tr key={e.id} className={confirming ? 'confirming' : undefined}>
                  <td className="sl-date">{formatDate(e.date)}</td>
                  <td>{describe(e)}</td>
                  <td><CategoryTag name={categoryName(e)} /></td>
                  <td className="sl-amount">{formatEuro(e.amount_cents)}</td>
                  <td className="sl-actions">
                    {confirming ? (
                      <>
                        <span role="alert" className="confirm-question">{t.deleteQuestion}</span>
                        <Button variant="danger" onClick={() => remove(e)} disabled={busy}><b>{t.delete}</b></Button>
                        <Button variant="link" onClick={() => keep(e.id)} data-keep="">{t.keep}</Button>
                      </>
                    ) : (
                      <>
                        <Button variant="link" onClick={() => startEdit(e)} aria-label={t.editLabel(e.description)}
                          data-edit-button={e.id}>{t.edit}</Button>
                        <Button variant="danger" onClick={() => askDelete(e)} aria-label={t.deleteLabel(e.description)}
                          data-delete-button={e.id}>{t.delete}</Button>
                      </>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>}
    </section>
  )
}

/** Capital first letter: "amount, highest first" -> "Amount, highest first" */
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Month, category and search filters. On phones also the "Sort by" menu (the list has no headings there).
 *  A filter that is set gets a black frame, so you can see the list isn't complete. */
function FilterBar({ expenses, categories, view, filtered, onFilters, onSort, onClear }: {
  expenses: Expense[]
  categories: Category[]
  view: View
  filtered: boolean
  onFilters: (change: Partial<Filters>) => void
  onSort: (sort: View['sort']) => void
  onClear: () => void
}) {
  const f = view.filters
  const monthLabelId = useId()
  const set = (on: boolean, name: string) => (on ? `${name} is-set` : name)
  return (
    <div className="filter-bar">
      <div className={set(f.month !== '', 'sl-field f-month')}>
        <span className="sl-field-label" id={monthLabelId}>{t.filterMonth}</span>
        <MonthPicker value={f.month} months={monthsOf(expenses)} onPick={(month) => onFilters({ month })}
          labelId={monthLabelId} withAll className="sl-field-control month-trigger-field" />
      </div>
      <Field className={set(f.category !== '', 'f-category')} label={t.filterCategory} value={f.category}
        options={[
          { value: '', label: t.allCategories },
          { value: 'none', label: t.noCategory },
          ...categories.map((c) => ({ value: String(c.id), label: c.name })),
        ]}
        onValueChange={(category) => onFilters({ category })} />
      <Field className={set(f.search.trim() !== '', 'f-search')} label={t.search} type="search" value={f.search}
        placeholder={t.searchPlaceholder} onValueChange={(search) => onFilters({ search })} />
      <Field className="f-sort" label={t.sortBy} value={`${view.sort.key}-${view.sort.direction}`}
        options={Object.entries(t.order).map(([value, label]) => ({ value, label: capital(label) }))}
        onValueChange={(value) => {
          const [key, direction] = value.split('-') as [SortKey, 'asc' | 'desc']
          onSort({ key, direction })
        }} />
      {filtered && (
        <button type="button" className="text-link clear-filters" onClick={onClear}>{t.clearFilters}</button>
      )}
    </div>
  )
}

/** A field inside a table row: no visible label (the column heading is the label), error below */
function CellInput(props: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  first?: boolean
  alignRight?: boolean
}) {
  const errorId = `cell-${props.label.replace(/\W/g, '')}-err`
  return (
    <span className="cell-field">
      <input
        className={props.error ? 'sl-field-control cell-control cell-invalid' : 'sl-field-control cell-control'}
        type="text"
        aria-label={props.label}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? errorId : undefined}
        style={props.alignRight ? { textAlign: 'right' } : undefined}
        {...(props.first ? { 'data-edit-first': '' } : {})}
      />
      {props.error && <span id={errorId} className="sl-field-error">{props.error}</span>}
    </span>
  )
}

/** Grey rows while the list loads, plus a status line for screen readers */
function LoadingList() {
  const block = (width: number) => <span className="placeholder" style={{ width, height: 14 }} />
  return (
    <section className="expense-section" aria-busy="true" aria-labelledby="list-h">
      <h2 id="list-h">{t.listTitle}</h2>
      <p role="status" className="loading-line">{t.loading}</p>
      <div aria-hidden="true" className="loading-rows">
        {[180, 140, 200, 120, 160].map((w, i) => (
          <div key={i} className="row-between loading-row">
            {block(80)}
            {block(w)}
            {block(72)}
          </div>
        ))}
      </div>
    </section>
  )
}
