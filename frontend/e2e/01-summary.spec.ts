// Screen 02: Summary (the dashboard opens first since phase 9, so each test opens the Summary). The test database holds the November 2026 sample statement and six budgets.
import { expect, test } from '@playwright/test'
import { goToMonth, openScreen, resetTestData } from './helpers.ts'

// Every test starts from the same November data, in any order
test.beforeEach(() => resetTestData())

test('November shows the total, the over-budget count and uncategorized spending', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Summary')
  await goToMonth(page, 'November 2026')

  await expect(page.locator('.sl-stat-value')).toHaveText(['1.547,14 €', '2 of 6', '8,99 €'])
  await expect(page.getByText('Eating out, Transport')).toBeVisible()
})

test('budget edit mode: save, a wrong amount, cancel', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Summary')
  await goToMonth(page, 'November 2026')
  const leisure = page.getByRole('textbox', { name: 'Budget for Leisure' })
  const edit = page.getByRole('button', { name: 'Edit budgets' })
  const save = page.getByRole('button', { name: 'Save budgets' })

  // Budgets are plain text until you click "Edit budgets"
  await expect(leisure).toHaveCount(0)
  await edit.click()
  await leisure.fill('70')
  await save.click()
  // Saved and tidied to cents: 61,90 € spent of 70,00 € leaves 8,10 €
  await expect(page.getByRole('cell', { name: '8,10 € left', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: '70,00 €', exact: true })).toBeVisible()
  await expect(leisure).toHaveCount(0)
  await expect(edit).toBeFocused()

  // A wrong amount blocks saving and says what to fix
  await edit.click()
  await leisure.fill('abc')
  await save.click()
  await expect(page.locator('.budget-table').getByText('Use a euro amount like 350,00')).toBeVisible() // (the hidden phone list has it too)
  await expect(leisure).toBeFocused()

  // Escape cancels: nothing changed
  await leisure.press('Escape')
  await expect(leisure).toHaveCount(0)
  await expect(page.getByRole('cell', { name: '70,00 €', exact: true })).toBeVisible()

  // It really was saved: leave the screen and come back
  await openScreen(page, 'Expenses')
  await openScreen(page, 'Summary')
  await expect(page.getByRole('cell', { name: '70,00 €', exact: true })).toBeVisible()
})

test('leaving with unsaved budget changes asks first', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Summary')
  await goToMonth(page, 'November 2026')
  await page.getByRole('button', { name: 'Edit budgets' }).click()
  await page.getByRole('textbox', { name: 'Budget for Leisure' }).fill('90')

  // "Stay": the month doesn't change and the typed amount is still there
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: 'Next month' }).click()
  await expect(page.locator('.month-picker span[aria-live]')).toHaveText('November 2026')
  await expect(page.getByRole('textbox', { name: 'Budget for Leisure' })).toHaveValue('90')

  // "Leave": the screen changes and nothing was saved
  page.once('dialog', (dialog) => dialog.accept())
  await openScreen(page, 'Expenses')
  await expect(page.getByRole('heading', { name: 'Every expense.' })).toBeVisible()
  await openScreen(page, 'Summary')
  await expect(page.getByRole('row').filter({ hasText: 'Leisure' })).toContainText('80,00 €') // the test data's budget
})

test('the month name opens a picker to jump straight to a month', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Summary')
  await page.getByRole('button', { name: /^Month/ }).click()
  const picker = page.getByRole('dialog', { name: 'Choose a month' })
  // Go to the year 2026 (the tests may run in a later year), then pick November
  for (let i = 0; i < 10 && !(await picker.getByText('2026', { exact: true }).isVisible()); i++) {
    await picker.getByRole('button', { name: 'Previous year' }).click()
  }
  await expect(picker.locator('.month-cell.has-expenses')).toHaveText(['Nov'])
  await picker.getByRole('button', { name: 'November 2026', exact: true }).click()
  await expect(picker).toHaveCount(0)
  await expect(page.locator('.sl-stat-value').first()).toHaveText('1.547,14 €')
  // The summary has no "All months": a month is always chosen
  await page.getByRole('button', { name: /^Month/ }).click()
  await expect(picker.getByRole('button', { name: 'All months' })).toHaveCount(0)
})

test('opens on the newest month with expenses and remembers the chosen month', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Summary')
  // The test data has expenses only in November 2026, so that month opens, not today's month
  await expect(page.locator('.month-picker span[aria-live]')).toHaveText('November 2026')

  // A chosen month stays when you visit another screen and come back
  await page.getByRole('button', { name: 'Previous month' }).click()
  await expect(page.locator('.month-picker span[aria-live]')).toHaveText('October 2026')
  await openScreen(page, 'Expenses')
  await openScreen(page, 'Summary')
  await expect(page.locator('.month-picker span[aria-live]')).toHaveText('October 2026')
})
