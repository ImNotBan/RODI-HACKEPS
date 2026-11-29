import { defineConfig, devices } from '@playwright/test'

/**
 * Proves e2e del flux complet al mòbil (390×844).
 * Cal el backend en marxa a 127.0.0.1:8000 (README · Frontend i backend junts).
 * El frontend s'aixeca sol amb `npm run dev` si encara no hi és.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 60_000,
  retries: 0,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:5173',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
