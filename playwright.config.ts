import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/ui',
  workers: 1,
  timeout: 30000,
  use: { baseURL: 'http://127.0.0.1:4287', channel: process.env.RR_BROWSER || 'chrome' },
  webServer: {
    command: 'npm run preview -- --port 4287 --strictPort',
    url: 'http://127.0.0.1:4287',
    reuseExistingServer: false,
  },
})
