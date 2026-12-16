import { useEffect, useState } from 'react'
import { Shell } from './components/Shell'
import { ExpensesScreen } from './screens/ExpensesScreen'
import { ImportScreen } from './screens/ImportScreen'
import { SummaryScreen } from './screens/SummaryScreen'
import { texts, type ScreenId } from './texts'
import { mayLeave } from './unsavedChanges'

// The whole app: the frame (Shell) plus the screen that is open.
// No router library (PLAN.md): which screen is open is just a piece of state.
function App() {
  const [screen, setScreen] = useState<ScreenId>('summary') // the app opens on the summary

  // Each screen sets the browser tab title, e.g. "Expenses – SpendLens"
  useEffect(() => {
    document.title = `${texts.screens[screen].nav} – ${texts.appName}`
  }, [screen])

  // Switching screens asks first if budgets are typed but not saved (unsavedChanges.ts)
  const open = (next: ScreenId) => {
    if (next !== screen && mayLeave()) setScreen(next)
  }

  return (
    <Shell active={screen} onSelect={open}>
      {screen === 'summary' && <SummaryScreen onNavigate={open} />}
      {screen === 'expenses' && <ExpensesScreen onNavigate={open} />}
      {screen === 'import' && <ImportScreen onNavigate={open} />}
    </Shell>
  )
}

export default App
