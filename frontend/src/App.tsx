import { useEffect, useState } from 'react'

// Where the FastAPI backend runs during development.
// Port 8001, because Windows already uses 8000 on this machine (see PROGRESS.md).
const API_URL = 'http://localhost:8001'

function App() {
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Runs once when the page loads: ask the backend for its hello message.
  useEffect(() => {
    fetch(`${API_URL}/hello`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data: { message: string }) => setMessage(data.message))
      .catch(() => setError('Could not reach the backend. Is it running on port 8001?'))
  }, [])

  return (
    <main>
      <h1>SpendLens</h1>
      {error && <p className="error">{error}</p>}
      {!error && !message && <p>Loading…</p>}
      {message && <p>{message}</p>}
    </main>
  )
}

export default App
