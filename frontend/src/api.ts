// Every call to the FastAPI backend lives in this file, so the screens never
// build URLs themselves. Shapes match backend/app/models.py and PLAN.md.

// The hosted version (phase 8) is built by GitHub Actions with VITE_API_URL set to the
// server on Render. On the laptop it isn't set, so the local backend is used:
// port 8001, because Windows already uses 8000 on this machine (see PROGRESS.md).
const HOSTED_API_URL: string | undefined = import.meta.env.VITE_API_URL
export const isHosted = Boolean(HOSTED_API_URL)
const API_URL = HOSTED_API_URL || 'http://localhost:8001'

// The shared password of the hosted version. Kept until the browser tab is closed.
const PASSWORD_KEY = 'spendlens-password'
export const password = {
  save: (value: string) => sessionStorage.setItem(PASSWORD_KEY, value),
  forget: () => sessionStorage.removeItem(PASSWORD_KEY),
}

export type Category = { id: number; name: string }

export type Expense = {
  id: number
  date: string // YYYY-MM-DD
  amount_cents: number
  description: string
  category_id: number | null
  source: 'manual' | 'csv'
  created_at: string
}

/** What we send to create or change an expense */
export type ExpenseIn = Pick<Expense, 'date' | 'amount_cents' | 'description' | 'category_id'>

export type SummaryLine = {
  category_id: number | null // null for the "Uncategorized" line
  name: string
  spent_cents: number
  limit_cents: number | null // null if there is no budget
  over_budget: boolean
}

export type MonthSummary = { month: string; total_cents: number; categories: SummaryLine[] }

/** GET /dashboard/{month} (phase 9). "So far" = up to `last_day`, the day of the newest expense. */
export type Dashboard = {
  month: string
  previous_month: string
  days_in_month: number
  last_day: number // 0 = no expenses this month
  total_cents: number
  expense_count: number
  fixed_cents: number // Rent, Utilities, Insurance, Phone & internet, Savings & investments
  budget_cents: number
  budget_left_cents: number // can be below 0
  budget_count: number
  running_cents: number[] // this month added up day by day, days 1..last_day
  previous_running_cents: number[] // last month added up day by day, every day
  previous_same_days_cents: number // last month, days 1..last_day
  categories: { name: string; cents: number; previous_cents: number }[] // biggest first
  months: { month: string; total_cents: number }[] // last 6 months up to this one
  trend: 'same' | 'more' | 'less' | 'no_previous'
  biggest_change: { name: string; difference_cents: number } | null
}

export type ImportResult = {
  imported: number
  errors: string[]
  categorized: number // new expenses that got a category automatically (earlier choice or AI)
  uncategorized: number // new expenses still without a category
  ai_status: 'ok' | 'no_key' | 'failed' | 'not_needed'
}

/** The backend could not be reached at all (not started, wrong port...) */
export class OfflineError extends Error {}

/** The backend answered, but with an error status (400, 404, 422...) */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** The server has a password set and the request didn't bring the right one (401) */
export class PasswordError extends ApiError {}

// One place that sends a request and turns the answer into data or an error.
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  const saved = sessionStorage.getItem(PASSWORD_KEY)
  const headers = new Headers(init?.headers)
  if (saved) headers.set('Authorization', `Bearer ${saved}`)
  try {
    response = await fetch(API_URL + path, { ...init, headers })
  } catch {
    throw new OfflineError('SpendLens cannot reach its server.')
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = body?.detail
    const message = typeof detail === 'string' ? detail : `HTTP ${response.status}`
    if (response.status === 401) throw new PasswordError(401, message)
    throw new ApiError(response.status, message)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

function sendJson(method: string, data: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
}

export const api = {
  categories: () => request<Category[]>('/categories'),
  expenses: () => request<Expense[]>('/expenses'),
  addExpense: (data: ExpenseIn) => request<Expense>('/expenses', sendJson('POST', data)),
  updateExpense: (id: number, data: ExpenseIn) => request<Expense>(`/expenses/${id}`, sendJson('PUT', data)),
  deleteExpense: (id: number) => request<void>(`/expenses/${id}`, { method: 'DELETE' }),
  summary: (month: string) => request<MonthSummary>(`/summary/${month}`),
  dashboard: (month: string) => request<Dashboard>(`/dashboard/${month}`),
  setBudget: (month: string, categoryId: number, limitCents: number) =>
    request<unknown>(`/budgets/${month}/${categoryId}`, sendJson('PUT', { limit_cents: limitCents })),
  importCsv: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<ImportResult>('/import', { method: 'POST', body: form })
  },
}
