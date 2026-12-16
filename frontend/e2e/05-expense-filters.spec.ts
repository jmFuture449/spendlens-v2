// Screen 02: Expenses, filtering and sorting the list (phase 7, feature 3).
// The November sample data has 15 expenses (1.547,14 €); 5 are Groceries, 4 of them "Supermarkt Frisch".
import { expect, test, type Page } from '@playwright/test'
import { openScreen, resetTestData } from './helpers.ts'

test.beforeEach(() => resetTestData())

const meta = (page: Page) => page.locator('.list-meta')
const tableRows = (page: Page) => page.locator('.expense-table tbody tr')
const filters = (page: Page) => page.locator('.filter-bar')

test('filter, search and sort the expense list', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Expenses')
  await expect(meta(page)).toHaveText('15 expenses · 1.547,14 € · newest first')
  await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveCount(0)

  // 1. Category: only Groceries
  await filters(page).getByLabel('Category').selectOption({ label: 'Groceries' })
  await expect(meta(page)).toHaveText('5 of 15 expenses · 326,20 € · newest first')
  await expect(tableRows(page)).toHaveCount(5)

  // 2. Search on top: capitals don't matter, the match is highlighted
  await filters(page).getByLabel('Search').fill('frisch')
  await expect(meta(page)).toHaveText('4 of 15 expenses · 321,10 € · newest first')
  await expect(tableRows(page).first().locator('mark')).toHaveText('Frisch')

  // 3. Sort by amount: first click highest first, second click lowest first
  const amount = page.getByRole('button', { name: 'Amount' })
  await amount.click()
  await expect(page.getByRole('columnheader', { name: 'Amount' })).toHaveAttribute('aria-sort', 'descending')
  await expect(tableRows(page).first()).toContainText('91,30 €')
  await amount.click()
  await expect(page.getByRole('columnheader', { name: 'Amount' })).toHaveAttribute('aria-sort', 'ascending')
  await expect(tableRows(page).first()).toContainText('67,15 €')
  await expect(meta(page)).toHaveText('4 of 15 expenses · 321,10 € · amount, lowest first')

  // 4. Nothing matches: a calm message, and "Clear filters" brings everything back (the sort stays)
  await filters(page).getByLabel('Search').fill('xyz')
  await expect(page.getByText('No expenses match these filters.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).first().click()
  await expect(meta(page)).toHaveText('15 expenses · 1.547,14 € · amount, lowest first')

  // 5. Uncategorized finds the rows that still need a category
  await filters(page).getByLabel('Category').selectOption({ label: 'Uncategorized' })
  await expect(tableRows(page)).toHaveCount(1)
  await expect(tableRows(page).first()).toContainText('Online-Abo Streaming')

  // 6. Filters stay when you leave the screen and come back
  await openScreen(page, 'Summary')
  await openScreen(page, 'Expenses')
  await expect(filters(page).getByLabel('Category')).toHaveValue('none')
  await expect(tableRows(page)).toHaveCount(1)
})

test('a new expense hidden by the filters gets a note', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Expenses')
  await filters(page).getByLabel('Month').selectOption({ label: 'November 2026' })

  // An October expense doesn't fit the November filter
  const form = page.locator('.add-section')
  await form.getByLabel('Date').fill('15.10.2026')
  await form.getByLabel('Description').fill('Playwright Oktoberkauf')
  await form.getByLabel('Amount (€)').fill('9,99')
  await form.getByRole('button', { name: 'Add expense' }).click()
  await expect(page.getByText("Added: Playwright Oktoberkauf. It's hidden by your filters.")).toBeVisible()
  await expect(meta(page)).toHaveText('15 of 16 expenses · 1.547,14 € · newest first')

  // The month menu now offers October too; "All months" shows everything
  await filters(page).getByLabel('Month').selectOption({ label: 'All months' })
  await expect(meta(page)).toHaveText('16 expenses · 1.557,13 € · newest first')
  await expect(filters(page).getByLabel('Month').locator('option')).toHaveText(['All months', 'November 2026', 'October 2026'])
})

test('on a phone, a "Sort by" menu replaces the column headers', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Menu' }).click()
  await openScreen(page, 'Expenses')
  await filters(page).getByLabel('Sort by').selectOption({ label: 'Amount, highest first' })
  await expect(page.locator('.expense-list > li').first()).toContainText('850,00 €')
  await expect(meta(page)).toHaveText('15 expenses · 1.547,14 € · amount, highest first')
})
