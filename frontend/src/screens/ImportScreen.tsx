// Screen 03: import a bank statement (CSV). Choose a file, it is sent right away,
// then the result shows what was saved, what was rejected and what was skipped.
// Designs: "03 Import", "Import · uploading", "Import · file rejected", "Import · file has no rows".
import { useEffect, useRef, useState, type DragEvent, type RefObject } from 'react'
import { api, OfflineError, type ImportResult } from '../api'
import { Button, OfflineNotice, PageHeader } from '../components/ui'
import { sortImportMessages, type RowMessage } from '../importMessages'
import { texts, type ScreenId } from '../texts'

const t = texts.import

type State =
  | { step: 'waiting' }
  | { step: 'uploading'; file: File }
  | { step: 'done'; file: File; result: ImportResult }
  | { step: 'offline'; file: File }
  | { step: 'error'; file: File }

export function ImportScreen({ onNavigate }: { onNavigate: (screen: ScreenId) => void }) {
  const [state, setState] = useState<State>({ step: 'waiting' })
  // Is the server there? Checked when the screen opens, like Summary and Expenses do by loading data,
  // so nobody picks a file first and only then learns that it can't work.
  const [server, setServer] = useState<'checking' | 'ok' | 'offline'>('checking')
  const inputRef = useRef<HTMLInputElement>(null)

  /** Ask the server for something tiny (the category list) just to see whether it answers */
  const checkServer = () =>
    api.categories().then(
      () => setServer('ok'),
      (error) => setServer(error instanceof OfflineError ? 'offline' : 'ok'), // other errors show up at upload
    )

  useEffect(() => {
    let cancelled = false
    api.categories().then(
      () => !cancelled && setServer('ok'),
      (error) => !cancelled && setServer(error instanceof OfflineError ? 'offline' : 'ok'),
    )
    return () => {
      cancelled = true
    }
  }, [])

  async function upload(file: File) {
    setState({ step: 'uploading', file })
    try {
      const result = await api.importCsv(file)
      setState({ step: 'done', file, result })
      setServer('ok')
    } catch (error) {
      const offline = error instanceof OfflineError
      setState({ step: offline ? 'offline' : 'error', file })
      setServer(offline ? 'offline' : 'ok')
    }
  }

  /** Back to the start, with keyboard focus on the file picker */
  const chooseAnother = () => {
    setState({ step: 'waiting' })
    if (inputRef.current) inputRef.current.value = '' // so the same file can be chosen again
    inputRef.current?.focus()
  }

  // When a result arrives, move focus (and the view) to it: on smaller screens it can be below the fold,
  // and screen readers then read it out.
  useEffect(() => {
    if (state.step === 'done' || state.step === 'error') document.getElementById('res-h')?.focus()
  }, [state.step])

  const fileName = state.step === 'waiting' ? undefined : state.file.name

  return (
    <>
      <PageHeader title={texts.screens.import.title} />
      {/* Try again re-sends the file if an upload failed, otherwise it just checks the server again */}
      {(state.step === 'offline' || server === 'offline') && (
        <OfflineNotice onRetry={() => (state.step === 'offline' ? upload(state.file) : checkServer())} />
      )}

      <div className="ruled import-layout">
        <section className="import-file" aria-labelledby="file-h">
          <h2 id="file-h">{t.chooseTitle}</h2>
          <FileDrop inputRef={inputRef} fileName={fileName} disabled={state.step === 'uploading' || server === 'offline'} dimmed={server === 'offline'} onFile={upload} />
          <div className="import-needs">
            <h3>{t.needsTitle}</h3>
            <p><code>{t.header}</code></p>
            <ul>
              {t.needs.map((parts, i) => (
                <li key={i}>
                  {/* every second piece is shown as code: "Dates as [03.11.2026] or [2026-11-03]" */}
                  {parts.map((part, j) => (j % 2 === 1 ? <code key={j}>{part}</code> : part))}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {state.step === 'waiting' && (
          <section className="import-result" aria-labelledby="res-h">
            <h2 id="res-h" tabIndex={-1}>{t.resultTitle}</h2>
            <p className="muted">{t.waiting}</p>
          </section>
        )}
        {state.step === 'uploading' && <Uploading name={state.file.name} />}
        {state.step === 'error' && (
          <section className="import-result" aria-labelledby="res-h">
            <h2 id="res-h" tabIndex={-1}>{t.resultTitle}</h2>
            <p role="alert">{texts.somethingWrong}</p>
            <div><Button variant="secondary" onClick={chooseAnother}>{t.chooseAnother}</Button></div>
          </section>
        )}
        {state.step === 'done' && (
          <Result name={state.file.name} result={state.result} onAnother={chooseAnother} onNavigate={onNavigate} />
        )}
      </div>
    </>
  )
}

/** The file picker. A <label> around a hidden <input type="file">: clicking anywhere opens the
 *  file dialog, and a file can also be dragged onto it. */
function FileDrop(props: {
  inputRef: RefObject<HTMLInputElement | null>
  fileName?: string
  disabled: boolean
  dimmed: boolean
  onFile: (file: File) => void
}) {
  const [active, setActive] = useState(false)
  const pick = (files: FileList | null) => {
    if (files?.[0] && !props.disabled) props.onFile(files[0])
  }
  return (
    <label
      className={['sl-drop', active && 'sl-drop-active', props.dimmed && 'is-disabled'].filter(Boolean).join(' ')}
      aria-disabled={props.disabled || undefined}
      onDragOver={(e: DragEvent) => {
        e.preventDefault()
        setActive(true)
      }}
      onDragLeave={() => setActive(false)}
      onDrop={(e: DragEvent) => {
        e.preventDefault()
        setActive(false)
        pick(e.dataTransfer.files)
      }}
    >
      <input
        ref={props.inputRef}
        type="file"
        accept=".csv,text/csv"
        disabled={props.disabled}
        onChange={(e) => pick(e.target.files)}
      />
      <span className="sl-drop-title">{t.dropTitle}</span>
      <span className="sl-field-hint">{t.dropHint}</span>
      {props.fileName && <span className="sl-drop-file">{t.selected(props.fileName)}</span>}
    </label>
  )
}

function Uploading({ name }: { name: string }) {
  return (
    <section className="import-result" aria-labelledby="res-h" aria-busy="true">
      <div className="result-head">
        <h2 id="res-h" tabIndex={-1}>{t.resultTitle}</h2>
        <p role="status" className="strong">{t.importing(name)}</p>
      </div>
      <div className="counts" aria-hidden="true">
        {[t.imported, t.rejected, t.skipped].map((label) => (
          <div className="count" key={label}>
            <span className="placeholder" style={{ width: 48, height: 44 }} />
            <span className="count-label muted">{label}</span>
          </div>
        ))}
      </div>
      <div><Button variant="secondary" disabled>{t.another}</Button></div>
    </section>
  )
}

function Result(props: {
  name: string
  result: ImportResult
  onAnother: () => void
  onNavigate: (screen: ScreenId) => void
}) {
  const { imported, errors, categorized, uncategorized, ai_status } = props.result
  const sorted = sortImportMessages(errors)

  // The whole file was refused (empty, no header, not a CSV)
  if (sorted.fileProblem && imported === 0) {
    return (
      <section className="import-result import-result-tight appear" role="alert" aria-labelledby="res-h">
        <div className="result-head">
          <h2 id="res-h" tabIndex={-1} className="negative">{t.failedTitle}</h2>
          <p className="small-muted">{t.nothingSaved(props.name)}</p>
        </div>
        <p className="boxed-line">
          {sorted.headerMissing ? (
            <>
              {t.headerProblem}
              <code>{t.header}</code>
            </>
          ) : (
            sorted.fileProblem
          )}
        </p>
        <p className="muted narrow">{sorted.headerMissing ? t.headerHelp : t.otherHelp}</p>
        <div><Button variant="secondary" onClick={props.onAnother}>{t.chooseAnother}</Button></div>
      </section>
    )
  }

  // Only the header line, no rows: nothing is wrong, so this is shown neutral, not red
  if (imported === 0 && errors.length === 0) {
    return (
      <section className="import-result import-result-tight appear" role="status" aria-labelledby="res-h">
        <div className="result-head">
          <h2 id="res-h" tabIndex={-1}>{t.noRowsTitle}</h2>
          <p className="small-muted">{t.nothingSaved(props.name)}</p>
        </div>
        <p className="boxed-line">{t.noRowsText}</p>
        <p className="muted narrow">{t.noRowsHelp}</p>
        <div><Button variant="secondary" onClick={props.onAnother}>{t.chooseAnother}</Button></div>
      </section>
    )
  }

  const rowsRead = imported + sorted.rejected.length + sorted.skipped.length + sorted.income.length
  return (
    <section className="import-result appear" aria-labelledby="res-h">
      <div className="result-head">
        <h2 id="res-h" tabIndex={-1}>{t.outcome(imported, sorted.rejected.length, sorted.skipped.length, sorted.income.length)}</h2>
        <p className="small-muted" role="status">{t.rowsRead(props.name, rowsRead)}</p>
      </div>

      <div className="counts">
        <Count value={imported} label={t.imported} tone={imported ? 'positive' : 'muted'} />
        <Count value={sorted.rejected.length} label={t.rejected} tone={sorted.rejected.length ? 'negative' : 'muted'} />
        <Count value={sorted.skipped.length} label={t.skipped} tone="muted" />
        {/* only ING files have income rows, so our own format keeps its three counts */}
        {sorted.income.length > 0 && <Count value={sorted.income.length} label={t.income} tone="muted" />}
      </div>

      {/* Only when new expenses came without a category; grey when the AI was off or failed */}
      {categorized + uncategorized > 0 && (
        <p className={ai_status === 'no_key' || ai_status === 'failed' ? 'muted narrow' : 'narrow'}>
          {t.aiLine(categorized, uncategorized, ai_status)}
        </p>
      )}

      {sorted.rejected.length > 0 && <RowList title={t.rejectedTitle} rows={sorted.rejected} kind="rejected" />}
      {sorted.skipped.length > 0 && <RowList title={t.skippedTitle} rows={sorted.skipped} kind="skipped" />}
      {sorted.income.length > 0 && <RowList title={t.incomeTitle} rows={sorted.income} kind="income" />}

      {sorted.rejected.length > 0 && <p className="muted narrow">{t.fixHint}</p>}
      <div className="button-row-wide">
        <Button onClick={() => props.onNavigate('expenses')}>{t.seeExpenses}</Button>
        <Button variant="secondary" onClick={props.onAnother}>{t.another}</Button>
      </div>
    </section>
  )
}

// "imported" (green) and "rejected" (red) get a coloured figure and a side bar when above 0,
// so the eye goes to them first; skipped counts are only information and stay grey.
function Count({ value, label, tone }: { value: number; label: string; tone: 'positive' | 'negative' | 'muted' }) {
  return (
    <div className={tone === 'muted' ? 'count' : `count count-strong count-strong-${tone}`}>
      <span className={`count-figure tone-${tone}`}>{value}</span>
      <span className={`count-label tone-${tone}`}>{label}</span>
    </div>
  )
}

function RowList({ title, rows, kind }: { title: string; rows: RowMessage[]; kind: 'rejected' | 'skipped' | 'income' }) {
  return (
    <div className="row-list-block">
      <h3>{title}</h3>
      <ul className={`row-list row-list-${kind}`}>
        {rows.map((r) => (
          <li key={r.row}>
            <span className="row-number">{t.row(r.row)}</span>
            <span>{r.text}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
