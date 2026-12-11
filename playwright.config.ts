import { defineConfig } from '@playwright/test';

/**
 * E2E suite driving the real PixiJS game through synthetic pointer events
 * on the canvas (the same technique used for manual browser checks).
 * A single worker keeps canvas/timer tests deterministic.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 1000, height: 700 },
    // Pin clock/locale so daily/streak-freeze tests never flake at a local
    // midnight or on a CI runner in another timezone.
    timezoneId: 'Europe/Istanbul',
    locale: 'tr-TR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: 'http://localhost:5173',
    // Locally reuse a running dev server; on CI always start a fresh one so
    // tests never run against a stale build.
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
