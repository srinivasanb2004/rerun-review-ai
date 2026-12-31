import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function begin(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'New review' }).click()
  await page.locator('textarea').fill('Apply a valid coupon')
}

test('swapping files preserves both selections and switches the direction', async ({ page }) => {
  await begin(page)
  await page.locator('[name=original]').setInputFiles('samples/retry.xml')
  await page.locator('[name=retry]').setInputFiles('samples/original.xml')
  await page.getByRole('button', { name: 'Swap files' }).click()
  await expect(page.locator('[name=original]')).toHaveValue(/original.xml$/)
  await expect(page.locator('[name=retry]')).toHaveValue(/retry.xml$/)
  await page.getByText('Compare reports').click()
  await page.getByText('Run details').click()
  await expect(page.getByText('Original failures absent from retry (3)')).toBeVisible()
})

test('warns for disjoint reports and keeps the summary redacted', async ({ page }) => {
  await begin(page)
  await page.locator('[name=original]').setInputFiles('samples/original.xml')
  await page
    .locator('[name=retry]')
    .setInputFiles({
      name: 'other.xml',
      mimeType: 'application/xml',
      buffer: Buffer.from(
        '<testsuite><testcase name="internal_billing"><error>secret log</error></testcase></testsuite>',
      ),
    })
  await page.getByText('Compare reports').click()
  await expect(page.locator('.notice')).toContainText('No shared test identities')
  await page.getByRole('button', { name: 'Export review' }).click()
  await expect(page.locator('pre')).toContainText('No shared test identities')
  await expect(page.locator('pre')).not.toContainText('internal_billing')
  await page.getByText('Follow-up checklist', { exact: true }).click()
  await expect(page.locator('pre')).toContainText('internal_billing')
  await expect(page.locator('pre')).not.toContainText('secret log')
  await page.getByText('Summary', { exact: true }).click()
  await expect(page.locator('pre')).not.toContainText('internal_billing')
})

test('download matches the named follow-up preview', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Run details').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Export review' }).click()
  await page.getByText('Follow-up checklist', { exact: true }).click()
  const preview = await page.locator('pre').textContent()
  expect(preview).toContain('reject_expired_coupon')
  expect(preview).not.toContain('apply_valid_coupon')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByText('Download text file').click(),
  ])
  expect(download.suggestedFilename()).toBe('rerun-follow-up.txt')
  expect(await readFile(await download.path(), 'utf8')).toBe(preview)
})

test('a large report keeps manual search and clear review available', async ({ page }) => {
  await begin(page)
  const many =
    '<testsuite>' +
    Array.from({ length: 201 }, (_, i) => '<testcase name="example_' + i + '"/>').join('') +
    '</testsuite>'
  for (const name of ['original', 'retry']) {
    await page
      .locator('[name=' + name + ']')
      .setInputFiles({
        name: name + '.xml',
        mimeType: 'application/xml',
        buffer: Buffer.from(many),
      })
  }
  await page.getByText('Compare reports').click()
  await expect(page.locator('.notice')).toContainText('identical')
  await page.getByText('Link a test').click()
  await expect(page.getByText(/AI is limited to 200/)).toBeVisible()
  await page.getByLabel('Search tests').fill('example_200')
  await page.getByText('example_200', { exact: true }).click()
  await page.getByText('Confirm link').click()
  await expect(page.locator('.criterion .Passed')).toHaveCount(1)
  await page.getByLabel('Clear review').click()
  await page.getByText('Clear and load sample').click()
  await expect(page.getByRole('heading', { name: 'Checkout flow' })).toBeVisible()
})

test('mobile import, review and export fit at 360 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await begin(page)
  for (const name of ['original', 'retry'])
    await page.locator('[name=' + name + ']').setInputFiles('samples/' + name + '.xml')
  await page.locator('[name=title]').fill('R'.repeat(80))
  const fits = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('dialog[open],html')).every(
        (n) => n.scrollWidth <= n.clientWidth + 1,
      ),
    )
  expect(await fits()).toBe(true)
  await page.getByText('Compare reports').click()
  await expect(page.locator('.criterion')).toHaveCount(1)
  expect(await fits()).toBe(true)
  await page.getByRole('button', { name: /Export/ }).click()
  await page.getByText('Follow-up checklist', { exact: true }).click()
  expect(await fits()).toBe(true)
})
