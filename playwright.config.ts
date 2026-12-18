import { defineConfig } from '@playwright/test';

/**
 * Smoke test del frontend: serve la build (target/www) con un backend simulato
 * (e2e/mock-backend.ts), quindi non serve avviare Spring Boot.
 * Prima eseguire: npm run build
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  // in CI un test instabile viene ripetuto prima di far fallire la pipeline; test.only non e' ammesso
  retries: process.env['CI'] ? 2 : 0,
  forbidOnly: !!process.env['CI'],
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4300',
    trace: 'off',
    // niente animazioni (prefers-reduced-motion): pagine ferme per axe, schermate e clic; le animazioni
    // si provano in e2e/movimento.spec.ts
    reducedMotion: 'reduce',
    // Facoltativo: percorso di un Chromium gia' installato, se diverso da quello di Playwright.
    launchOptions: process.env['PW_CHROMIUM_PATH'] ? { executablePath: process.env['PW_CHROMIUM_PATH'] } : {},
  },
  webServer: {
    command: 'node e2e/static-server.mjs target/www 4300',
    url: 'http://127.0.0.1:4300/index.html',
    reuseExistingServer: !process.env['CI'],
  },
});
