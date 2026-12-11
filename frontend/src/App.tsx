import { useCallback, useEffect, useState } from 'react'
import { api, OfflineError } from './api'
import { Shell } from './components/Shell'
import { OfflineNotice, PageHeader } from './components/ui'
import { texts, type ScreenId } from './texts'

// The whole app: the frame (Shell) plus the screen that is open.
// No router library (PLAN.md): which screen is open is just a piece of state.
function App() {
  const [screen, setScreen] = useState<ScreenId>('summary') // the app opens on the summary
  const [status, setStatus] = useState<'checking' | 'ok' | 'offline'>('checking')

  // Foundation check: ask the backend for the categories to see if it's reachable.
  // The real screens (next steps) replace this with their own data.
  const check = useCallback(() => {
    api
      .categories()
      .then(() => setStatus('ok'))
      .catch((error) => setStatus(error instanceof OfflineError ? 'offline' : 'ok'))
  }, [])
  useEffect(check, [check])

  // Each screen sets the browser tab title, e.g. "Expenses – SpendLens"
  useEffect(() => {
    document.title = `${texts.screens[screen].nav} – ${texts.appName}`
  }, [screen])

  return (
    <Shell active={screen} onSelect={setScreen}>
      <PageHeader title={texts.screens[screen].title} />
      {status === 'offline' ? <OfflineNotice
          onRetry={() => {
            setStatus('checking')
            check()
          }}
        /> : <p>{texts.comingNext}</p>}
    </Shell>
  )
}

export default App
