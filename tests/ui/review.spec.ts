import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Checkout flow', { exact: true })).toBeVisible()
})
test('sample evidence, filter, reset search, details', async ({ page }) => {
  await expect(page.locator('.criterion')).toHaveCount(5)
  await page.getByRole('button', { name: 'Needs review 3' }).click()
  await expect(page.locator('.criterion')).toHaveCount(3)
  await page.getByPlaceholder('Search criteria').fill('zzzzzz')
  await page.getByText('Clear filters').click()
  await page.getByText('Run details').click()
  await expect(page.getByText('Original failures absent from retry (3)')).toBeVisible()
  await page.keyboard.press('Escape')
})
test('import, link, undo and export locally', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.getByText('New review', { exact: true }).first().click()
  await page.locator('textarea').fill('Apply a valid coupon\nDelivery fee')
  await page.locator('[name=original]').setInputFiles('samples/original.xml')
  await page.locator('[name=retry]').setInputFiles('samples/retry.xml')
  await page.getByText('Compare reports').click()
  await expect(page.locator('.criterion .Unlinked')).toHaveCount(2)
  await page.getByText('Link a test').click()
  await page.getByText('apply_valid_coupon', { exact: true }).click()
  await page.getByText('Confirm link').click()
  await expect(page.locator('.criterion .Passed')).toHaveCount(1)
  await page.getByText('Change', { exact: true }).click()
  await page.getByText(/None of these/).click()
  await page.getByText('Leave unlinked', { exact: true }).click()
  await expect(page.locator('.criterion .Unlinked')).toHaveCount(2)
  await page.getByText('Export', { exact: false }).first().click()
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByText('Download text file').click(),
  ])
  const content = await readFile(await file.path(), 'utf8')
  expect(content).toContain('Counts only')
  expect(content).not.toContain('coupon')
  expect(requests.filter((url) => !url.endsWith('favicon.ico'))).toEqual([])
})
test('invalid input leaves sample intact', async ({ page }) => {
  await page.getByText('New review').first().click()
  await page.locator('textarea').fill('A')
  for (const name of ['original', 'retry'])
    await page
      .locator('[name=' + name + ']')
      .setInputFiles({
        name: 'bad.xml',
        mimeType: 'application/xml',
        buffer: Buffer.from('<not-junit/>'),
      })
  await page.getByText('Compare reports').click()
  await expect(page.getByRole('alert')).toContainText('Original report')
  await page.keyboard.press('Escape')
  await expect(page.locator('.criterion')).toHaveCount(5)
})
test('mobile mixed sample and detail', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.getByText('New review').first().click()
  await page.getByText('Mixed results').click()
  await page.getByText('Keep cart items after refresh').first().click()
  await expect(page.locator('.detail .Skipped')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
test('local model unavailable leaves reviewer in control', async ({ page }) => {
  await page.route('**/ranker.worker*.js', (r) => r.abort())
  await page.getByText('Change', { exact: true }).click()
  await page.getByText('Rank with local AI').click()
  await expect(page.getByRole('status')).toContainText('AI unavailable', { timeout: 10000 })
  await page.getByText('Confirm link').click()
  await expect(page.locator('.criterion .Missing')).toHaveCount(3)
})
