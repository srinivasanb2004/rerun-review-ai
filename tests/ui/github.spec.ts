import { test, expect, type Page } from '@playwright/test'
const url = 'https://github.com/demo/project/pull/12'
const hash = '#pr=demo/project/12'
const head = 'a'.repeat(40)
const base = 'b'.repeat(40)
const counts = {
  first: 5,
  retry: 2,
  firstFailures: 5,
  retryFailures: 0,
  missing: 3,
  missingFailures: 3,
  recovered: 2,
  newFailures: 0,
  retryOnly: 0,
  skipped: 0,
  ambiguous: 0,
  base: 5,
  added: 0,
  removed: 0,
  regressions: 0,
}
const entry = { run: 499, attempt: 1, head, base, passed: false, counts }
const body =
  '<!-- rerun-review-ai:v1 -->\n<!-- rr-data:' + JSON.stringify(entry) + ' -->\n## Rerun Review AI'

async function mock(page: Page, latest = head) {
  const calls: string[] = []
  await page.route('https://api.github.com/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    expect(req.method()).toBe('GET')
    expect(req.headers().authorization).toBeUndefined()
    expect(req.headers().referer).toBeUndefined()
    calls.push(path)
    if (path === '/repos/demo/project/pulls/12')
      return route.fulfill({
        json: { number: 12, state: 'open', head: { sha: latest }, base: { sha: base } },
      })
    if (path === '/repos/demo/project/issues/12/comments')
      return route.fulfill({ json: [{ body, user: { login: 'github-actions[bot]' } }] })
    return route.abort()
  })
  return calls
}

test('public PR lookup, refresh and closing preserve the selected local criterion', async ({
  page,
}) => {
  const calls = await mock(page)
  await page.goto('/')
  await page.getByText('Allow guest checkout', { exact: true }).click()
  await page.getByRole('button', { name: 'PR reports' }).click()
  expect(calls).toHaveLength(0)
  await page.getByLabel('Public PR URL').fill(url)
  await page.getByText('Load report').click()
  await expect(page.locator('.pr-card')).toContainText('Needs review')
  await expect(page.locator('.pr-metrics strong').last()).toHaveText('3')
  await expect(page.getByText('View GitHub Actions run')).toHaveAttribute(
    'href',
    'https://github.com/demo/project/actions/runs/499/attempts/1',
  )
  expect(calls).toHaveLength(2)
  await page.getByText('Refresh', { exact: true }).click()
  await expect(page.locator('.pr-card')).toBeVisible()
  expect(calls).toHaveLength(4)
  await page.keyboard.press('Escape')
  await expect(page.locator('#evidence')).toContainText('Allow guest checkout')
})

test('a shared PR link warns on a superseded report and fits a phone', async ({ page }) => {
  await mock(page, 'c'.repeat(40))
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/' + hash)
  await expect(page.getByText('Outdated report')).toBeVisible()
  expect(
    await page.evaluate(() =>
      [document.documentElement, document.querySelector('dialog')!].every(
        (n) => n.scrollWidth <= n.clientWidth + 1,
      ),
    ),
  ).toBe(true)
  await page.getByLabel('Close', { exact: true }).click()
  expect(new URL(page.url()).hash).toBe('')
})

test('a malformed URL never leaves the browser and rate limiting has a clear recovery', async ({
  page,
}) => {
  let total = 0
  await page.route('https://api.github.com/**', async (route) => {
    total++
    await route.fulfill({ status: 403 })
  })
  await page.goto('/')
  await page.getByLabel('PR reports').click()
  await page.getByLabel('Public PR URL').fill('https://wrong.example/a/b/pull/1')
  await page.getByText('Load report').click()
  await expect(page.getByRole('alert')).toContainText('Use a public GitHub')
  expect(total).toBe(0)
  await page.getByText('Try a real PR').click()
  await expect(page.getByRole('alert')).toContainText('limited anonymous requests')
  expect(total).toBe(1)
})

test('read-only PRs without a report point to the Actions tab', async ({ page }) => {
  await mock(page)
  await page.route('**/issues/12/comments**', (route) => route.fulfill({ json: [] }))
  await page.goto('/' + hash)
  await expect(page.getByRole('alert')).toContainText('Actions tab')
})

test('AI report shows the current line, repair and direct GitHub thread only', async ({ page }) => {
  await mock(page)
  const code = { files: 1, lines: 30, groups: 1, total: 1, blockers: 0 }
  const user = { login: 'github-actions[bot]' }
  const item = {
    user,
    id: 52,
    line: 10,
    side: 'RIGHT',
    path: 'src/amount.ts',
    commit_id: head,
    body: '<!-- rr-inline:v1 -->\n**AI suggestion**\n\n`Incorrect result for a negative amount`\n\nSuggested fix · `Return the signed difference.`',
  }
  await page.route('**/issues/12/comments**', (route) =>
    route.fulfill({
      json: [
        { user, body: body.replace(JSON.stringify(entry), JSON.stringify({ ...entry, code })) },
      ],
    }),
  )
  await page.route('**/pulls/12/comments**', (route) =>
    route.fulfill({ json: [{ ...item, path: 'old.ts', original_commit_id: base }, item] }),
  )
  await page.goto('/' + hash)
  await expect(page.getByLabel('AI line review')).toContainText('30 changed lines')
  await expect(page.getByLabel('AI line review')).not.toContainText('old.ts')
  await page.getByText('src/amount.ts:10').click()
  await expect(page.getByText(/Return the signed difference/)).toBeVisible()
  await expect(page.getByText('Open inline comment')).toHaveAttribute(
    'href',
    url + '#discussion_r52',
  )
  await page.setViewportSize({ width: 360, height: 780 })
  expect(await page.locator('dialog').evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(
    true,
  )
})
