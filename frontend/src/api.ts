// Every call to the FastAPI backend lives in this file, so the screens never
// build URLs themselves. Shapes match backend/app/models.py and PLAN.md.

// Port 8001, because Windows already uses 8000 on this machine (see PROGRESS.md).
const API_URL = 'http://localhost:8001'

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

// One place that sends a request and turns the answer into data or an error.
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(API_URL + path, init)
  } catch {
    throw new OfflineError('SpendLens cannot reach its server.')
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = body?.detail
    const message = typeof detail === 'string' ? detail : `HTTP ${response.status}`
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
  setBudget: (month: string, categoryId: number, limitCents: number) =>
    request<unknown>(`/budgets/${month}/${categoryId}`, sendJson('PUT', { limit_cents: limitCents })),
  importCsv: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<ImportResult>('/import', { method: 'POST', body: form })
  },
}
