// Screen 01: Summary. The test database holds the November 2026 sample statement and six budgets.
import { expect, test } from '@playwright/test'
import { goToMonth, openScreen, resetTestData } from './helpers.ts'

// Every test starts from the same November data, in any order
test.beforeEach(() => resetTestData())

test('November shows the total, the over-budget count and uncategorized spending', async ({ page }) => {
  await page.goto('/')
  await goToMonth(page, 'November 2026')

  await expect(page.locator('.sl-stat-value')).toHaveText(['1.547,14 €', '2 of 6', '8,99 €'])
  await expect(page.getByText('Eating out, Transport')).toBeVisible()
})

test('a budget is saved as "70,00", and a wrong amount shows a message', async ({ page }) => {
  await page.goto('/')
  await goToMonth(page, 'November 2026')
  const leisure = page.getByRole('textbox', { name: 'Budget for Leisure' })

  // A short amount is saved and tidied to cents.
  // Wait until the screen shows the new "left" amount (61,90 € spent of 70,00): otherwise the
  // test types on faster than any person, and the screen's refresh resets the field it types in.
  await leisure.fill('70')
  await leisure.press('Enter')
  await expect(page.getByRole('cell', { name: '8,10 € left', exact: true })).toBeVisible()
  await expect(leisure).toHaveValue('70,00')

  // Letters are refused with a message
  await leisure.fill('abc')
  await leisure.press('Enter')
  await expect(page.getByText('Use a euro amount like 350,00')).toBeVisible()

  // Typing the same amount again tidies it too (the bug found on 2026-12-14)
  await leisure.fill('70')
  await leisure.press('Enter')
  await expect(leisure).toHaveValue('70,00')
  await expect(page.getByText('Use a euro amount like 350,00')).toBeHidden()

  // It really was saved: leave the screen and come back
  await openScreen(page, 'Expenses')
  await openScreen(page, 'Summary')
  await goToMonth(page, 'November 2026')
  await expect(page.getByRole('textbox', { name: 'Budget for Leisure' })).toHaveValue('70,00')
})

test('the month name opens a picker to jump straight to a month', async ({ page }) => {
  await page.goto('/')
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
  // The test data has expenses only in November 2026, so that month opens, not today's month
  await expect(page.locator('.month-picker span[aria-live]')).toHaveText('November 2026')

  // A chosen month stays when you visit another screen and come back
  await page.getByRole('button', { name: 'Previous month' }).click()
  await expect(page.locator('.month-picker span[aria-live]')).toHaveText('October 2026')
  await openScreen(page, 'Expenses')
  await openScreen(page, 'Summary')
  await expect(page.locator('.month-picker span[aria-live]')).toHaveText('October 2026')
})
