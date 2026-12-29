import { defineConfig } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import dotenv from 'dotenv'
dotenv.config({ quiet: true })
const baseURL = 'http://127.0.0.1:4198'
if (
  !process.env.TEST_DATABASE_URL ||
  process.env.NODE_ENV === 'production' ||
  !['localhost', '127.0.0.1'].includes(new URL(process.env.TEST_DATABASE_URL).hostname) ||
  !new URL(process.env.TEST_DATABASE_URL).pathname.endsWith('_test')
)
  throw Error('Browser tests need a local test database ending in _test.')
process.env.NX_UI_PASSWORD ??= randomBytes(18).toString('hex')
process.env.NX_UI_SCHEMA ??= 'browser_' + randomBytes(10).toString('hex')
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.js',
  workers: 1,
  timeout: 55000,
  use: {
    baseURL,
    launchOptions: process.env.TEST_CHROMIUM ? { executablePath: process.env.TEST_CHROMIUM } : {},
  },
  webServer: {
    command: 'node tests/browser-server.js',
    url: baseURL + '/ready',
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 7500 },
    env: { PORT: '4198', APP_ORIGIN: baseURL, HOST: '127.0.0.1' },
  },
})
