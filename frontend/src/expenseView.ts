// Filtering and sorting the expense list (phase 7, feature 3).
// Everything happens in the browser: the list is small, so GET /expenses stays as it is.
import type { Expense } from './api'

/** What the person picked. Empty strings mean "all". */
export type Filters = {
  month: string // "2026-11", or '' for all months
  category: string // a category id, 'none' for Uncategorized, or '' for all
  search: string // part of the description
}

export type SortKey = 'date' | 'description' | 'category' | 'amount'
export type Sort = { key: SortKey; direction: 'asc' | 'desc' }

export type View = { filters: Filters; sort: Sort }

export const noFilters: Filters = { month: '', category: '', search: '' }
export const defaultSort: Sort = { key: 'date', direction: 'desc' } // newest first, as before

/** The view is kept here (outside the screen), so it stays while the app is open,
 *  also when you switch to Summary and back. Reloading the page starts fresh. */
let savedView: View = { filters: noFilters, sort: defaultSort }
export const loadView = () => savedView
export const saveView = (view: View) => {
  savedView = view
}

export const hasFilters = (f: Filters) => f.month !== '' || f.category !== '' || f.search.trim() !== ''

const lower = (text: string) => text.toLocaleLowerCase('de-DE')

/** Does this expense pass all three filters? */
export function matches(expense: Expense, f: Filters): boolean {
  if (f.month && !expense.date.startsWith(f.month + '-')) return false
  if (f.category === 'none' && expense.category_id !== null) return false
  if (f.category && f.category !== 'none' && String(expense.category_id) !== f.category) return false
  const search = lower(f.search.trim())
  return search === '' || lower(expense.description).includes(search)
}

/** Clicking a column: the first click uses the most useful direction (newest, highest, A–Z),
 *  clicking the same column again reverses it. */
export function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
  return { key, direction: key === 'date' || key === 'amount' ? 'desc' : 'asc' }
}

const byText = (a: string, b: string) => a.localeCompare(b, 'de-DE', { sensitivity: 'base' })

/** A sorted copy. Ties are ordered newest first, so the order never jumps around. */
export function sortExpenses(list: Expense[], sort: Sort, categoryName: (e: Expense) => string | null): Expense[] {
  const newestFirst = (a: Expense, b: Expense) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1)
  const flip = sort.direction === 'asc' ? 1 : -1
  const compare = (a: Expense, b: Expense): number => {
    switch (sort.key) {
      case 'date':
        return -flip * newestFirst(a, b)
      case 'amount':
        return flip * (a.amount_cents - b.amount_cents)
      case 'description':
        return flip * byText(a.description, b.description)
      case 'category': {
        const [na, nb] = [categoryName(a), categoryName(b)]
        if (na === nb) return 0
        if (na === null) return 1 // Uncategorized always last
        if (nb === null) return -1
        return flip * byText(na, nb)
      }
    }
  }
  return [...list].sort((a, b) => compare(a, b) || newestFirst(a, b))
}

/** The months that have expenses, newest first: ["2026-11", "2026-10"] */
export function monthsOf(list: Expense[]): string[] {
  return [...new Set(list.map((e) => e.date.slice(0, 7)))].sort().reverse()
}

/** Splits a description into pieces, marking the parts that match the search (for highlighting).
 *  Gives up (one unmarked piece) if lower-casing changes the length, e.g. for some special letters. */
export function splitMatches(text: string, search: string): { text: string; match: boolean }[] {
  const needle = lower(search.trim())
  const haystack = lower(text)
  if (!needle || haystack.length !== text.length) return [{ text, match: false }]
  const pieces: { text: string; match: boolean }[] = []
  let from = 0
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, from)) {
    if (at > from) pieces.push({ text: text.slice(from, at), match: false })
    pieces.push({ text: text.slice(at, at + needle.length), match: true })
    from = at + needle.length
  }
  if (from < text.length) pieces.push({ text: text.slice(from), match: false })
  return pieces
}
