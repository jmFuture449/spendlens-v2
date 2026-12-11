import { useEffect, useState } from 'react'
import { Shell } from './components/Shell'
import { ExpensesScreen } from './screens/ExpensesScreen'
import { ImportScreen } from './screens/ImportScreen'
import { SummaryScreen } from './screens/SummaryScreen'
import { texts, type ScreenId } from './texts'

// The whole app: the frame (Shell) plus the screen that is open.
// No router library (PLAN.md): which screen is open is just a piece of state.
function App() {
  const [screen, setScreen] = useState<ScreenId>('summary') // the app opens on the summary

  // Each screen sets the browser tab title, e.g. "Expenses – SpendLens"
  useEffect(() => {
    document.title = `${texts.screens[screen].nav} – ${texts.appName}`
  }, [screen])

  return (
    <Shell active={screen} onSelect={setScreen}>
      {screen === 'summary' && <SummaryScreen onNavigate={setScreen} />}
      {screen === 'expenses' && <ExpensesScreen onNavigate={setScreen} />}
      {screen === 'import' && <ImportScreen onNavigate={setScreen} />}
    </Shell>
  )
}

export default App
