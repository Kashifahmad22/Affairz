import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  projects: [
    { name: 'mobile', testMatch: '**/smoke.spec.ts', use: { viewport: { width: 375, height: 812 } } },
    { name: 'tablet', testMatch: '**/smoke.spec.ts', use: { viewport: { width: 768, height: 900 } } },
    { name: 'laptop', testMatch: '**/smoke.spec.ts', use: { viewport: { width: 1024, height: 900 } } },
    { name: 'desktop', testMatch: '**/smoke.spec.ts', use: { viewport: { width: 1440, height: 1000 } } },
    { name: 'gallery-desktop', testMatch: '**/gallery.spec.ts', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'gallery-mobile', testMatch: '**/gallery.spec.ts', use: { viewport: { width: 390, height: 844 } } },
    { name: 'shell-mobile', testMatch: '**/shell.spec.ts', use: { viewport: { width: 390, height: 844 } } },
    { name: 'shell-tablet', testMatch: '**/shell.spec.ts', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'shell-laptop', testMatch: '**/shell.spec.ts', use: { viewport: { width: 1024, height: 768 } } },
    { name: 'shell-desktop', testMatch: '**/shell.spec.ts', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'today-mobile', testMatch: '**/today.spec.ts', use: { viewport: { width: 390, height: 844 } } },
    { name: 'today-tablet', testMatch: '**/today.spec.ts', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'today-desktop', testMatch: '**/today.spec.ts', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'article-mobile', testMatch: '**/article.spec.ts', use: { viewport: { width: 390, height: 844 } } },
    { name: 'article-tablet', testMatch: '**/article.spec.ts', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'article-desktop', testMatch: '**/article.spec.ts', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'practice-mobile', testMatch: '**/practice.spec.ts', use: { viewport: { width: 390, height: 844 } } },
    { name: 'practice-tablet', testMatch: '**/practice.spec.ts', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'practice-desktop', testMatch: '**/practice.spec.ts', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'authenticated', testMatch: '**/authenticated.spec.ts', use: { viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: [
    { command: 'pnpm --filter @affairz/web dev --host 127.0.0.1 --port 5173', url: 'http://127.0.0.1:5173', reuseExistingServer: true, timeout: 120_000 },
    { command: 'pnpm --filter @affairz/api dev --host 127.0.0.1', url: 'http://127.0.0.1:4000/api/v1/health', reuseExistingServer: true, timeout: 120_000 },
  ],
});
