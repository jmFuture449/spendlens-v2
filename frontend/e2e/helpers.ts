// Small helpers shared by the browser tests.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, type Page } from '@playwright/test'

const backend = (path: string) => fileURLToPath(new URL(`../../backend/${path}`, import.meta.url))

/** Full path of a test CSV in backend/tests/fixtures */
export const fixture = (name: string) => backend(`tests/fixtures/${name}`)

/** Put the test database back to the November sample data (runs backend/tests/e2e_data.py).
 *  Called before each test, so no test depends on what an earlier one added or deleted. */
export function resetTestData() {
  execFileSync(backend('.venv/Scripts/python.exe'), [backend('tests/e2e_data.py')])
}

/** Click a screen in the sidebar: 'Dashboard', 'Summary', 'Expenses' or 'Import'.
 *  The buttons read "01 Summary", "02 Expenses", …, so the number is matched too. */
export async function openScreen(page: Page, name: 'Dashboard' | 'Summary' | 'Expenses' | 'Import') {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: new RegExp(`^\\d+ ${name}$`) })
    .click()
}

/** On the Summary, click ← or → until the given month (e.g. "November 2026") is shown.
 *  The Summary opens on the newest month with expenses (November in the test data), so this is often 0 clicks. */
export async function goToMonth(page: Page, target: string) {
  const label = page.locator('.month-picker span[aria-live]')
  const wanted = new Date(`1 ${target}`).getTime()
  for (let i = 0; i < 60; i++) {
    const shown = (await label.textContent())?.trim() ?? ''
    if (shown === target) return
    const before = new Date(`1 ${shown}`).getTime() > wanted
    await page.getByRole('button', { name: before ? 'Previous month' : 'Next month' }).click()
  }
  await expect(label).toHaveText(target)
}
