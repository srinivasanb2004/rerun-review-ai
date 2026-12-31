import { test, expect } from '@playwright/test'
import { readdir, writeFile } from 'node:fs/promises'
import { keyword } from '../../src/core/rank'
// Synthetic retrieval exercise. Freeze the labels before testing alternative rankers.
const names = [
  'reset_forgotten_password_by_email',
  'reject_incorrect_password',
  'stop_duplicate_payment',
  'download_invoice_as_pdf',
  'filter_orders_by_date',
  'sort_catalog_by_price_ascending',
  'block_sale_when_out_of_stock',
  'refund_cancelled_purchase',
  'remove_saved_card',
  'switch_interface_to_dark_mode',
  'retain_draft_when_offline',
  'find_product_by_sku',
  'prevent_deleting_last_admin',
  'translate_menu_to_french',
  'round_order_total_to_two_decimals',
  'accept_correct_password',
  'send_shipping_email',
  'print_shipping_label',
  'sort_catalog_by_price_descending',
  'keep_saved_card',
  'allow_deleting_regular_member',
  'hide_discontinued_product',
  'resume_upload_when_online',
  'create_account_with_email',
  'change_display_name',
  'send_invoice_by_email',
  'sort_orders_by_date',
  'accept_single_payment',
  'void_pending_payment',
  'show_menu_in_english',
]
const queries = [
  'Email the user a link to recover a lost password',
  'Deny login when the password is wrong',
  'A second click must never charge twice',
  'Customers can save a PDF of the bill',
  'Show orders from a chosen date range',
  'Cheapest products should appear first',
  'Do not let customers buy items with zero inventory',
  'Return the money after a buyer cancels an order',
  'Users can erase a stored payment card',
  'Offer a dark colour scheme',
  'Keep unsent edits without an internet connection',
  'Look up an item using its stock keeping unit',
  'The only remaining administrator cannot be removed',
  'Display the menu in French',
  'The order total is rounded to two decimal places',
  'Let a buyer choose gift wrapping',
  'Export an address book',
  'Schedule weekly digest notifications',
  'Apply store credit at checkout',
  'Allow a customer to set a profile picture',
]
test('synthetic ranking comparison', async ({ page }) => {
  test.skip(process.env.RR_BENCH !== '1', 'Requires model download')
  test.setTimeout(240000)
  const file = (await readdir('dist/assets')).find(
    (n) => n.startsWith('ranker.worker') && n.endsWith('.js'),
  )
  if (!file) throw Error('Run the production build first.')
  const tests = names.map((name, i) => ({
    name,
    id: String(i),
    group: '',
    suite: 'Shop',
    result: 'Passed' as const,
  }))
  await page.goto('/')
  const start = Date.now()
  const ranks = await page.evaluate(
    async ({ file, queries, names }) => {
      const w = new Worker('/assets/' + file, { type: 'module' })
      const rows: number[][] = []
      try {
        for (const query of queries) {
          const ids = await new Promise<number[]>((resolve, reject) => {
            w.onerror = (e) => reject(Error(e.message))
            w.onmessage = (e) =>
              e.data.error ? reject(Error('Model failed')) : resolve(e.data.indices)
            w.postMessage({ query, names })
          })
          rows.push(ids)
        }
        return rows
      } finally {
        w.terminate()
      }
    },
    { file, queries, names },
  )
  const rows = queries.map((q, i) => ({
    query: q,
    expected: i < 15 ? names[i] : null,
    keywords: keyword(q, tests).map((j) => names[+j]),
    ai: ranks[i].map((j) => names[j]),
  }))
  const metrics = (key: 'keywords' | 'ai') => ({
    first: rows.filter((r) => r.expected && r[key][0] === r.expected).length,
    top3: rows.filter((r) => r.expected && r[key].includes(r.expected)).length,
    anySuggestionWhenNoLink: rows.filter((r) => !r.expected && r[key].length > 0).length,
  })
  expect(rows).toHaveLength(20)
  const summary = {
    matchable: 15,
    unmatched: 5,
    keywords: metrics('keywords'),
    ai: metrics('ai'),
    elapsedMs: Date.now() - start,
  }
  console.log(summary)
  await writeFile('test-results/ranking.json', JSON.stringify({ summary, rows }, null, 2))
})
