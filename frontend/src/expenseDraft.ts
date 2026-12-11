// An expense while someone is typing it: everything is still text, exactly as typed.
// `checkDraft` turns it into data for the API, or into friendly messages per field.
// The backend checks too, but its messages are technical ("amount_cents must be greater than 0"),
// so the frontend checks first (decided 2026-12-11).
import type { Expense, ExpenseIn } from './api'
import { centsToInput, formatDate, parseDate, parseEuro, todayInput } from './format'
import { texts } from './texts'

export type Draft = {
  date: string // "03.11.2026"
  description: string
  categoryId: string // "" means Uncategorized; select fields always hold text
  amount: string // "12,50"
}

export type DraftErrors = Partial<Record<keyof Draft, string>>

const e = texts.expenses.errors

/** An empty form with today's date */
export function emptyDraft(categoryId = ''): Draft {
  return { date: todayInput(), description: '', categoryId, amount: '' }
}

/** A stored expense, turned back into text for editing */
export function draftFromExpense(expense: Expense): Draft {
  return {
    date: formatDate(expense.date),
    description: expense.description,
    categoryId: expense.category_id === null ? '' : String(expense.category_id),
    amount: centsToInput(expense.amount_cents),
  }
}

/** Either { data } ready to send, or { errors } with one message per wrong field */
export function checkDraft(draft: Draft): { data: ExpenseIn; errors?: undefined } | { errors: DraftErrors; data?: undefined } {
  const errors: DraftErrors = {}

  const date = parseDate(draft.date)
  if (date === 'bad') errors.date = e.dateFormat
  if (date === 'no-such-day') errors.date = e.dateNoSuchDay

  const description = draft.description.trim()
  if (description === '') errors.description = e.description

  const cents = parseEuro(draft.amount)
  if (draft.amount.trim() === '') errors.amount = e.amountMissing
  else if (cents === null || cents <= 0) errors.amount = e.amountInvalid

  if (Object.keys(errors).length > 0) return { errors }
  return {
    data: {
      date: date as string,
      description,
      amount_cents: cents as number,
      category_id: draft.categoryId === '' ? null : Number(draft.categoryId),
    },
  }
}
