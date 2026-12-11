// Sorting the answer of POST /import for the screen.
// The backend sends { imported, errors: [...] }, and the errors list holds three kinds of messages:
//   "Row 6: invalid date '32.13.2026', this day does not exist"         -> a rejected row
//   "Row 2: skipped, already imported (2026-11-01, 850.00, Miete ...)" -> a skipped duplicate
//   "The file is empty, ..." or "Row 1: header missing ..."           -> the whole file failed
// Only the wording tells them apart, so if backend/app/importer.py changes its wording,
// this file must change too (noted in PROGRESS.md).
import { formatDate, formatEuro } from './format'

export type RowMessage = { row: string; text: string }

export type SortedMessages = {
  fileProblem: string | null // set when the whole file was refused
  headerMissing: boolean // the most common file problem gets its own help text
  rejected: RowMessage[]
  skipped: RowMessage[]
}

const ROW = /^Row (\d+):\s*(.*)$/s
const SKIPPED = /^skipped, already imported \((\d{4}-\d{2}-\d{2}), (\d+)\.(\d{2}), (.*)\)$/s

/** "invalid date ..." -> "Invalid date ..." */
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function sortImportMessages(errors: string[]): SortedMessages {
  const sorted: SortedMessages = { fileProblem: null, headerMissing: false, rejected: [], skipped: [] }

  for (const message of errors) {
    const row = ROW.exec(message)
    // No row number, or row 1 (the header): the file as a whole could not be used.
    if (!row || row[1] === '1') {
      const text = row ? row[2] : message
      sorted.fileProblem = capitalize(text)
      sorted.headerMissing = text.startsWith('header missing')
      continue
    }
    const skip = SKIPPED.exec(row[2])
    if (skip) {
      const [, date, euros, cents, description] = skip
      const amount = formatEuro(Number(euros) * 100 + Number(cents))
      sorted.skipped.push({ row: row[1], text: `${formatDate(date)} · ${amount} · ${description}` })
    } else {
      sorted.rejected.push({ row: row[1], text: capitalize(row[2]) })
    }
  }
  return sorted
}
