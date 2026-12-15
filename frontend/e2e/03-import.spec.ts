// Screen 03: Import, with the project's own test CSVs from backend/tests/fixtures.
import { expect, test } from '@playwright/test'
import { fixture, openScreen, resetTestData } from './helpers.ts'

// Every test starts from the same November data, in any order
test.beforeEach(() => resetTestData())

test('mixed_demo.csv: valid rows are imported, broken rows listed, a second import skips them', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Import')
  const fileInput = page.locator('.sl-drop input[type="file"]')
  const heading = page.locator('#res-h')

  await fileInput.setInputFiles(fixture('mixed_demo.csv'))
  await expect(heading).toHaveText('12 imported, 3 rows need fixing.')
  await expect(page.locator('.count-figure')).toHaveText(['12', '3', '0'])
  await expect(page.locator('.row-list-rejected .row-number')).toHaveText(['Row 6', 'Row 8', 'Row 11'])

  // The same file again: nothing new, the 12 rows are recognised and skipped
  await page.getByRole('button', { name: 'Import another file' }).click()
  await fileInput.setInputFiles(fixture('mixed_demo.csv'))
  await expect(heading).toHaveText('Nothing imported, 3 rows need fixing.')
  await expect(page.locator('.count-figure')).toHaveText(['0', '3', '12'])
})

test('a file without header is refused, a file with only the header has no rows', async ({ page }) => {
  await page.goto('/')
  await openScreen(page, 'Import')
  const fileInput = page.locator('.sl-drop input[type="file"]')
  const heading = page.locator('#res-h')

  await fileInput.setInputFiles(fixture('missing_header.csv'))
  await expect(heading).toHaveText("This file couldn't be imported.")

  await page.getByRole('button', { name: 'Choose another file' }).click()
  await fileInput.setInputFiles(fixture('header_only.csv'))
  await expect(heading).toHaveText('This file has no expenses in it.')
})
