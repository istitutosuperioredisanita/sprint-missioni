import { defineConfig } from '@playwright/test';

/**
 * Smoke test contro un backend Spring Boot gia' avviato (e2e-backend/smoke.spec.ts): nessun backend simulato.
 *   E2E_BACKEND_URL=http://localhost:8080 npm run e2e:backend
 */
export default defineConfig({
  testDir: './e2e-backend',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: (process.env['E2E_BACKEND_URL'] ?? 'http://localhost:8080').replace(/\/?$/, '/'),
    trace: 'off',
    launchOptions: process.env['PW_CHROMIUM_PATH'] ? { executablePath: process.env['PW_CHROMIUM_PATH'] } : {},
  },
});
