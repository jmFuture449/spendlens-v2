// Settings for the Playwright browser tests in e2e/. Run them from the project folder with
// `npm run e2e` (or `npm run e2e-watch` to watch each step in a window).
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  // The tests share one test database, so they run one after the other, in file order.
  workers: 1,
  fullyParallel: false,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'en-GB',
    trace: 'retain-on-failure', // on a failure, a step-by-step recording to look at
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
  webServer: [
    {
      // The backend on a throwaway database (see backend/tests/e2e_server.py).
      command: '..\\backend\\.venv\\Scripts\\python.exe ..\\backend\\tests\\e2e_server.py',
      url: 'http://localhost:8001/categories',
      // Safety lock: if another backend already runs on port 8001 (e.g. `npm run backend` with the
      // real database), stop with an error instead of running the tests against it.
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      // The frontend. If it is already running (`npm run frontend`), that one is used.
      command: 'npm run dev',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 30_000,
    },
  ],
})
