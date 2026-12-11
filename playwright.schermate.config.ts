import { defineConfig } from '@playwright/test';

import base from './playwright.config';

/**
 * Schermate delle pagine principali, fuori dalla suite e2e (scripts/schermate). Usa la stessa build servita in
 * locale e lo stesso backend simulato dei test e2e.
 *   npm run build && npm run schermate
 */
export default defineConfig({
  ...base,
  testDir: './scripts/schermate',
  reporter: [['list']],
});
