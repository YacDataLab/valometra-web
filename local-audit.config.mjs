import { defineConfig } from '@playwright/test';

const localUrl = 'http://127.0.0.1:18728';
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/local-audit.spec.mjs',
  timeout: 35_000,
  reporter: [['line'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.AUDIT_BASE_URL || localUrl,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM }
      : {},
  },
  webServer: process.env.AUDIT_BASE_URL
    ? undefined
    : {
        command: 'python3 -m http.server 18728 --bind 127.0.0.1 --directory public',
        url: localUrl,
      },
});
