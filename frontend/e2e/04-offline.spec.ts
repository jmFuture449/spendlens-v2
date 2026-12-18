// "Server not reachable": the test blocks every request to the backend, so nothing has to be stopped.
import { expect, test } from '@playwright/test'
import { openScreen, resetTestData } from './helpers.ts'

// Every test starts from the same November data, in any order
test.beforeEach(() => resetTestData())

const BACKEND = 'http://localhost:8001/**'

test('without the server every screen shows the notice, and Try again recovers', async ({ page }) => {
  await page.route(BACKEND, (route) => route.abort()) // the backend "disappears"
  await page.goto('/')
  const notice = page.getByRole('heading', { name: "SpendLens can't reach its server." })

  await expect(notice).toBeVisible() // Dashboard

  await openScreen(page, 'Summary')
  await expect(notice).toBeVisible()

  await openScreen(page, 'Expenses')
  await expect(notice).toBeVisible()

  await openScreen(page, 'Import')
  await expect(notice).toBeVisible()
  const fileInput = page.locator('.sl-drop input[type="file"]')
  await expect(fileInput).toBeDisabled() // the drop box is dimmed and can't be used

  await page.unroute(BACKEND) // the backend is back
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(notice).toBeHidden()
  await expect(fileInput).toBeEnabled()
})
