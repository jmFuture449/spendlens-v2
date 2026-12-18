// Turning backend values into text for people, and back.
// The backend always speaks in cents ("1250") and ISO dates ("2026-11-03").
// People see and type German formats: "12,50 €" and "03.11.2026".

/** 154714 -> "1.547,14 €" */
export function formatEuro(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(Math.round(cents))
  const euros = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const rest = String(abs % 100).padStart(2, '0')
  return `${sign}${euros},${rest} €`
}

/** 154714 -> "1.547,14" (for input fields, without the € sign) */
export function centsToInput(cents: number): string {
  return formatEuro(cents).replace(' €', '')
}

/**
 * What someone typed -> cents, or null if it isn't a euro amount.
 * Accepts "12,50", "12.50", "12", "1.234,56" and "1234,5".
 */
export function parseEuro(text: string): number | null {
  let t = text.trim().replace(/\s|€/g, '')
  if (t === '') return null
  if (t.includes(',')) {
    // German style: dots group thousands, the comma separates the cents
    t = t.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    // "1.234" means one thousand two hundred thirty-four
    t = t.replace(/\./g, '')
  }
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const [euros, decimals = ''] = t.split('.')
  return Number(euros) * 100 + Number(decimals.padEnd(2, '0'))
}

/** "2026-11-03" -> "03.11.2026" */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return d ? `${d}.${m}.${y}` : iso
}

/**
 * "03.11.2026" (or "3.11.2026") -> "2026-11-03",
 * "bad" if it isn't written like a date, "no-such-day" for dates like 31.11.2026.
 */
export function parseDate(text: string): string | 'bad' | 'no-such-day' {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text.trim())
  if (!m) return 'bad'
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const check = new Date(Date.UTC(year, month - 1, day))
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return 'no-such-day'
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Today's date as "03.11.2026", the default for the add form */
export function todayInput(): string {
  const now = new Date()
  return `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`
}

/** "2026-11" -> "November 2026" */
export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

/** 154714 -> "1.547 €" (whole euros, for charts and the insight) */
export function formatEuroRounded(cents: number): string {
  return formatEuro(Math.round(cents / 100) * 100).replace(',00', '')
}

/** ("2026-12", 9) -> "9 Dec" */
export function formatDay(month: string, day: number): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/** The current month as "2026-11" */
export function currentMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/** ("2026-01", -1) -> "2025-12" */
export function shiftMonth(month: string, step: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + step, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
