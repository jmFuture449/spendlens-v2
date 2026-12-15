// Screen 02: Expenses. Add with mistakes, add correctly, edit, then delete (first "Keep", then for real).
import { expect, test } from '@playwright/test'
import { openScreen, resetTestData } from './helpers.ts'

// Every test starts from the same November data, in any order
test.beforeEach(() => resetTestData())

const NAME = 'Playwright Testkauf'

test('add, edit and delete an expense', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Expenses')
  const form = page.locator('.add-section')

  // 1. Mistakes: a day that doesn't exist, no description, a negative amount
  await form.getByLabel('Date').fill('31.11.2026')
  await form.getByLabel('Amount (€)').fill('-5')
  await form.getByRole('button', { name: 'Add expense' }).click()
  await expect(form.getByText("This day doesn't exist. Use a real date, e.g. 30.11.2026")).toBeVisible()
  await expect(form.getByText('Enter a description')).toBeVisible()
  await expect(form.getByText('Enter an amount above 0, like 12,50')).toBeVisible()

  // 2. Fixed: the expense is added and shows in the table
  await form.getByLabel('Date').fill('28.11.2026')
  await form.getByLabel('Description').fill(NAME)
  await form.getByLabel('Category').selectOption({ label: 'Leisure' })
  await form.getByLabel('Amount (€)').fill('12,50')
  await form.getByRole('button', { name: 'Add expense' }).click()
  await expect(page.getByText(`Added: ${NAME}`)).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: NAME })
  await expect(row).toContainText('12,50 €')

  // 3. Edit the amount in the row
  await page.getByRole('button', { name: `Edit ${NAME}` }).click()
  await page.getByRole('textbox', { name: 'Amount in euros' }).fill('15')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(row).toContainText('15,00 €')

  // 4. Delete: "Keep" leaves it, "Delete" removes it
  await page.getByRole('button', { name: `Delete ${NAME}` }).click()
  // (Look inside the table row: the hidden phone list has the same question.)
  await expect(row.getByText('Delete this expense?')).toBeVisible()
  await page.getByRole('button', { name: 'Keep', exact: true }).click()
  await expect(row).toBeVisible()

  await page.getByRole('button', { name: `Delete ${NAME}` }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText(`Deleted: ${NAME}`)).toBeVisible()
  await expect(row).toHaveCount(0)
})
