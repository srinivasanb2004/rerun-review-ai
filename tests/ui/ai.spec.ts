import { test, expect } from '@playwright/test'
test('opt-in MiniLM ranking with fictional data', async ({ page }) => {
  test.skip(process.env.RR_LIVE_AI !== '1', 'Requires the prepared model or permission to fetch it')
  test.setTimeout(115000)
  const external: string[] = []
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.protocol === 'https:') {
      external.push(url.hostname)
      expect(req.method()).toBe('GET')
      expect(decodeURIComponent(url.pathname)).not.toMatch(/coupon|checkout/i)
    }
  })
  page.on('requestfailed', (req) =>
    console.log(req.method(), new URL(req.url()).hostname, req.failure()?.errorText),
  )
  page.on('response', (r) => {
    if (r.status() >= 400) console.log(r.status(), new URL(r.url()).hostname)
  })
  page.on('pageerror', (e) => console.log(e.message))
  if (process.env.RR_OFFLINE_AI === '1') {
    await page.route('**/*', (route) =>
      new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
    )
  }
  await page.goto('/')
  await page.getByRole('button', { name: 'Try AI matching' }).click()
  await expect(page.getByRole('dialog')).toContainText('Reject an expired coupon')
  expect(external).toEqual([])
  const now = Date.now()
  await page.getByText('Rank with local AI').click()
  const status = page.getByRole('status')
  await expect(status).toHaveText(/AI ranked|AI unavailable/, { timeout: 96000 })
  console.log('Result after', Date.now() - now, 'ms:', await status.textContent())
  await expect(status).toContainText('AI ranked')
  const suggestions = page.locator('.choice:has(em) b')
  expect(await suggestions.count()).toBeGreaterThan(0)
  expect(await suggestions.count()).toBeLessThanOrEqual(3)
  console.log('Ranked tests:', await suggestions.allTextContents())
  await expect(suggestions.first()).toHaveText('reject_expired_coupon')
  console.log('External asset hosts:', [...new Set(external)])
  if (process.env.RR_OFFLINE_AI === '1') expect(external).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.locator('.criterion .Missing')).toHaveCount(3)
})

test('AI leaves an unmatched requirement unlinked and manual search available', async ({
  page,
}) => {
  test.skip(process.env.RR_LIVE_AI !== '1', 'Requires MiniLM')
  test.setTimeout(115000)
  if (process.env.RR_OFFLINE_AI === '1') {
    await page.route('**/*', (route) =>
      new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
    )
  }
  await page.goto('/')
  await page.getByRole('button', { name: 'New review' }).click()
  await page.locator('textarea').fill('Forecast tomorrow’s rainfall in millimetres')
  for (const name of ['original', 'retry'])
    await page.locator('[name=' + name + ']').setInputFiles('samples/' + name + '.xml')
  await page.getByText('Compare reports').click()
  await page.getByText('Link a test').click()
  await page.getByText('Rank with local AI').click()
  const status = page.getByRole('status')
  await expect(status).toHaveText(/No close AI match|AI ranked|AI unavailable/, { timeout: 96000 })
  await expect(status).toContainText('No close AI match')
  await expect(page.locator('.choice em')).toHaveCount(0)
  await page.getByLabel('Search tests').fill('allow_guest_checkout')
  await expect(page.getByText('allow_guest_checkout', { exact: true })).toBeVisible()
  await page.getByText('Leave unlinked', { exact: true }).click()
  await expect(page.locator('.criterion .Unlinked')).toHaveCount(1)
})
