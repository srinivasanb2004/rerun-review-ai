import { test, expect } from '@playwright/test'
test('opt-in MiniLM download and ranking with fictional data', async ({ page }) => {
  test.skip(process.env.RR_LIVE_AI !== '1', 'Downloads the external MiniLM model')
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
  await page.goto('/')
  await page.getByText('Change', { exact: true }).click()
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
  expect(await suggestions.allTextContents()).toContain('reject_expired_coupon')
  console.log('External asset hosts:', [...new Set(external)])
  await page.keyboard.press('Escape')
  await expect(page.locator('.criterion .Missing')).toHaveCount(3)
})