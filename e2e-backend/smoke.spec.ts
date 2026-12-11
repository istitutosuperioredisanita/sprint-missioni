import { expect, test } from '@playwright/test';

/**
 * Smoke test contro un backend vero (non simulato), per accorgersi se il backend simulato degli e2e
 * (e2e/mock-backend.ts) si allontana dalle API reali. Si avvia a parte:
 *
 *   docker run -p 8080:8080 -e SPRING_PROFILES_ACTIVE=showcase,swagger consiglionazionalericerche/sprint-missioni:latest
 *   npm run e2e:backend
 *
 * Indirizzo e credenziali da variabili d'ambiente: E2E_BACKEND_URL (predefinito http://localhost:8080),
 * E2E_UTENTE ed E2E_PASSWORD (predefiniti quelli del profilo showcase, user/user).
 */
const UTENTE = process.env['E2E_UTENTE'] ?? 'user';
const PASSWORD = process.env['E2E_PASSWORD'] ?? 'user';

test('il backend pubblica l\'applicazione Angular e le traduzioni', async ({ page, request }) => {
  const risposta = await page.goto('/');
  expect(risposta?.ok()).toBe(true);
  await expect(page.locator('app-root')).toBeAttached();
  for (const lingua of ['it', 'en']) {
    const i18n = await request.get(`i18n/${lingua}.json`);
    expect(i18n.ok()).toBe(true);
    expect(await i18n.json()).toHaveProperty('global');
  }
});

test('api/profile/info risponde con il formato atteso dal frontend', async ({ request }) => {
  const risposta = await request.get('api/profile/info');
  expect(risposta.ok()).toBe(true);
  const profilo = await risposta.json();
  expect(Array.isArray(profilo.activeProfiles)).toBe(true);
  if ('keycloakEnabled' in profilo) expect(typeof profilo.keycloakEnabled).toBe('boolean');
});

test('senza accesso le API rispondono 401, non con una pagina HTML', async ({ request }) => {
  const risposta = await request.get('api/current-account', { failOnStatusCode: false });
  expect([401, 403]).toContain(risposta.status());
});

test('accesso con utente e password e home con il nome dell\'utente', async ({ page, request }) => {
  const profilo = await (await request.get('api/profile/info')).json();
  test.skip(profilo.keycloakEnabled === true, 'backend con Keycloak: l\'accesso passa dal SSO');
  await page.goto('/#/login');
  await page.locator('#username').fill(UTENTE);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => location.hash), { timeout: 30_000 }).toBe('#/');
  await expect(page.locator('app-home')).toBeVisible();
  // il token sta nella sessione della scheda
  expect(await page.evaluate(() => sessionStorage.getItem('token'))).toContain('access_token');
});
