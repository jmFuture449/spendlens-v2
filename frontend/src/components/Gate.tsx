// The check before the app opens (phase 8). It asks the server once:
// - answer OK → the app opens (on the laptop that is always the case);
// - 401 → the server has a password set: show the password form;
// - no answer (hosted version only) → the server on Render is asleep: show
//   "Waking up the server…" and keep trying for about a minute.
// On the laptop an offline backend opens the app straight away, so each screen shows
// its usual "backend isn't running" notice.
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { api, isHosted, OfflineError, password, PasswordError } from '../api'
import { texts } from '../texts'
import { Button, Field, OfflineNotice } from './ui'

const SHOW_WAKING_AFTER_MS = 2500 // a normal answer comes much faster
const RETRY_EVERY_MS = 3000
const GIVE_UP_AFTER_MS = 90_000 // Render's free plan usually wakes up within a minute

type State = 'checking' | 'waking' | 'password' | 'offline' | 'open'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function Gate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('checking')
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const run = useRef(0) // a newer check makes older ones stop

  /** Ask the server until it answers; returns 'open', 'password' or 'offline' */
  const check = useCallback(async (): Promise<State> => {
    const thisRun = ++run.current
    const started = Date.now()
    const slow = setTimeout(() => run.current === thisRun && setState('waking'), SHOW_WAKING_AFTER_MS)
    try {
      while (true) {
        try {
          await api.categories()
          return 'open'
        } catch (error) {
          if (error instanceof PasswordError) return 'password'
          if (!(error instanceof OfflineError) || !isHosted) return 'open' // the screens show their own message
          if (Date.now() - started > GIVE_UP_AFTER_MS || run.current !== thisRun) return 'offline'
          setState('waking')
          await wait(RETRY_EVERY_MS)
        }
      }
    } finally {
      clearTimeout(slow)
    }
  }, [])

  // First check when the app opens (the state starts as 'checking')
  useEffect(() => {
    check().then(setState)
  }, [check])

  /** "Try again" after the server didn't wake up */
  function retry() {
    setState('checking')
    check().then(setState)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!typed) return setError(texts.gate.passwordEmpty)
    setSending(true)
    password.save(typed)
    const result = await check()
    setSending(false)
    if (result === 'password') {
      password.forget()
      setError(texts.gate.passwordWrong)
      setState('password')
    } else {
      setState(result)
    }
  }

  if (state === 'open') return <>{children}</>
  if (state === 'checking') return null // only a moment

  return (
    <main className="gate">
      <div className="sl-wordmark">
        {texts.appName}
        <i aria-hidden="true" />
      </div>
      {state === 'waking' && (
        <section role="status" className="gate-panel">
          <h1>{texts.gate.wakingTitle}</h1>
          <p>{texts.gate.wakingText}</p>
          <div className="gate-progress" aria-hidden="true" />
        </section>
      )}
      {state === 'offline' && <OfflineNotice onRetry={retry} />}
      {state === 'password' && (
        <form className="gate-panel" onSubmit={submit} noValidate>
          <h1>{texts.gate.passwordTitle}</h1>
          <p>{texts.gate.passwordText}</p>
          <Field
            label={texts.gate.passwordLabel}
            type="password"
            autoComplete="current-password"
            autoFocus
            value={typed}
            onValueChange={(value) => {
              setTyped(value)
              setError('')
            }}
            error={error || undefined}
          />
          <div>
            <Button type="submit" disabled={sending}>
              {sending ? texts.gate.checking : texts.gate.open}
            </Button>
          </div>
        </form>
      )}
    </main>
  )
}
