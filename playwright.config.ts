import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.SEATRELAY_TEST_URL ?? 'http://127.0.0.1:4178'

export default defineConfig({
  testDir: 'tests/e2e',
  reporter: 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.SEATRELAY_TEST_URL ? undefined : {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4178 --strictPort',
    url: baseURL,
  },
})
