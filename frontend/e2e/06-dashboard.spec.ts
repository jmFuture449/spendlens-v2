// Screen 01: the dashboard (phase 9). The test database holds the November 2026 sample statement
// and six budgets, so November is the newest month and October has nothing to compare with.
import { expect, test } from '@playwright/test'
import { openScreen, resetTestData } from './helpers.ts'

// Every test starts from the same November data, in any order
test.beforeEach(() => resetTestData())

test('the app opens on the dashboard with the newest month', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your month so far.' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: /Dashboard$/ })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.locator('.dash-month')).toHaveText('November 2026')

  // Spent so far, day-to-day spending (without Rent 850 €), budget left (1.560 € minus 1.538,15 €)
  await expect(page.locator('.sl-stat-value')).toHaveText(['1.547,14 €', '697,14 €', '21,85 €'])
  await expect(page.getByText('until 29 Nov · 15 expenses')).toBeVisible()
  await expect(page.getByText('Nothing from October to compare with yet.')).toBeVisible()

  // The charts: ring list biggest first, the 6-month bars described for screen readers
  await expect(page.locator('.ring-legend li').first()).toContainText('Rent850,00 €')
  await expect(page.getByRole('img', { name: /^Spending per month:/ })).toHaveAttribute('aria-label', /November 2026 1\.547,14 €/)
})

test('a new expense shows up on the dashboard', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Expenses')
  const form = page.locator('.add-section')
  await form.getByLabel('Date').fill('30.11.2026')
  await form.getByLabel('Description').fill('Playwright Dashboard')
  await form.getByLabel('Amount (€)').fill('10,00')
  await form.getByRole('button', { name: 'Add expense' }).click()
  await expect(page.getByText(/Added: Playwright Dashboard/)).toBeVisible()

  await openScreen(page, 'Dashboard')
  await expect(page.locator('.sl-stat-value').first()).toHaveText('1.557,14 €')
})

test('no sideways scrolling on a phone, also after the window gets narrower', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('img', { name: /^Spending added up/ })).toBeVisible()
  await page.setViewportSize({ width: 375, height: 812 })
  // The charts redraw for the new width: the page is never wider than the window
  await expect
    // (a string, because the test files are type-checked without the browser's `document`)
    .poll(() => page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth'))
    .toBe(0)
})
