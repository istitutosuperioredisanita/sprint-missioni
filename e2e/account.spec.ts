import { expect, Page, test } from '@playwright/test';

import { loginAndOpen, mockBackend } from './mock-backend';

// Pagine dell'account (impostazioni, cambio password, registrazione): validazione, messaggi, errori del server e dati inviati.

test.beforeEach(async ({ page }) => {
  await page.route('https://apps.cnr.it/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
});

/** Registra le chiamate di scrittura (il backend simulato non registra quelle di account e cambio password). */
async function registraInvii(page: Page, rotta: RegExp, esito: { status: number; body: string; contentType?: string } = { status: 200, body: '{}' }) {
  const inviati: unknown[] = [];
  await page.route(rotta, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const corpo = route.request().postData();
    try {
      inviati.push(JSON.parse(corpo ?? 'null'));
    } catch {
      inviati.push(corpo); // il cambio password invia la stringa nuda, non un oggetto JSON
    }
    return route.fulfill({ status: esito.status, contentType: esito.contentType ?? 'application/json', body: esito.body });
  });
  return inviati;
}

test('impostazioni: dati letti dal server, validazione dei campi e salvataggio', async ({ page }) => {
  await mockBackend(page);
  const esito = { status: 200, body: '{}', contentType: 'application/json' };
  const inviati = await registraInvii(page, /\/api\/current-account$/, esito);
  await loginAndOpen(page, '/settings');
  const pagina = page.locator('app-settings');
  await expect(pagina.locator('h2')).toContainText('mario.rossi');
  const salva = pagina.getByTestId('salva');

  await expect(pagina.getByTestId('firstName')).toHaveValue('Mario');
  await expect(pagina.getByTestId('lastName')).toHaveValue('Rossi');
  await expect(pagina.getByTestId('email')).toHaveValue('mario.rossi@example.org');
  await expect(salva).toBeEnabled();

  // Campo obbligatorio svuotato: messaggio di errore e pulsante disabilitato.
  await pagina.getByTestId('firstName').fill('');
  await pagina.getByTestId('firstName').blur();
  await expect(pagina.locator('[campoErrore]')).toContainText('Il nome è obbligatorio');
  await expect(salva).toBeDisabled();

  // E-mail non valida e troppo corta.
  await pagina.getByTestId('firstName').fill('Maria');
  await pagina.getByTestId('email').fill('non-una-email');
  await pagina.getByTestId('email').blur();
  await expect(salva).toBeDisabled();
  await expect(pagina.locator('[campoErrore]')).toHaveCount(1);
  await pagina.getByTestId('email').fill('maria.rossi@example.org');
  await expect(pagina.locator('[campoErrore]')).toHaveCount(0);
  await expect(salva).toBeEnabled();

  // Limite di lunghezza: il campo non accetta piu' di 50 caratteri.
  await pagina.getByTestId('lastName').fill('x'.repeat(60));
  await expect(pagina.getByTestId('lastName')).toHaveValue('x'.repeat(50));
  await pagina.getByTestId('lastName').fill('Bianchi');

  await salva.click();
  await expect(pagina.getByTestId('esito-ok')).toBeVisible();
  expect(inviati).toHaveLength(1);
  expect(inviati[0]).toMatchObject({ firstName: 'Maria', lastName: 'Bianchi', email: 'maria.rossi@example.org', login: 'mario.rossi' });

  // E-mail gia' usata da un altro account: messaggio dedicato al posto dell'esito positivo.
  Object.assign(esito, { status: 400, contentType: 'text/plain', body: 'e-mail address already in use' });
  await salva.click();
  await expect(pagina.getByTestId('esito-email')).toBeVisible();
  await expect(pagina.getByTestId('esito-ok')).toHaveCount(0);
});

test('password: lunghezza, robustezza, password diverse e invio', async ({ page }) => {
  await mockBackend(page);
  const inviati = await registraInvii(page, /\/change_password$/);
  await loginAndOpen(page, '/password');
  const pagina = page.locator('app-password');
  const salva = pagina.getByTestId('salva');

  await expect(salva).toBeDisabled();
  await pagina.getByTestId('password').fill('abc');
  await pagina.getByTestId('password').blur();
  await expect(pagina.locator('[campoErrore]')).toContainText('almeno 5 caratteri');
  await expect(salva).toBeDisabled();

  // scala della barra di robustezza: solo minuscole = 1 tacca, password varia e lunga = 5
  await pagina.getByTestId('password').fill('abcdefg');
  await expect(pagina.getByTestId('forza-password')).toHaveAttribute('data-tacche', '1');
  await pagina.getByTestId('password').fill('Segreta1!x');
  await expect(pagina.getByTestId('forza-password')).toHaveAttribute('data-tacche', '5');
  await pagina.getByTestId('password').fill('segreta1');
  await pagina.getByTestId('confirmPassword').fill('diversa22');
  await expect(salva).toBeEnabled();
  await salva.click();
  await expect(pagina.getByTestId('esito-diverse')).toBeVisible();
  expect(inviati).toHaveLength(0);

  await pagina.getByTestId('confirmPassword').fill('segreta1');
  await salva.click();
  await expect(pagina.getByTestId('esito-ok')).toBeVisible();
  await expect(pagina.getByTestId('esito-diverse')).toHaveCount(0);
  expect(inviati).toEqual(['segreta1']);
});

test('registrazione: utente in minuscole e cifre, e-mail valida, utente gia\' registrato, invio con la lingua corrente', async ({ page }) => {
  await mockBackend(page);
  const esito = { status: 201, body: '', contentType: 'application/json' };
  const inviati = await registraInvii(page, /\/api\/register$/, esito);
  await page.goto('/#/register');
  const pagina = page.locator('app-register');
  const registra = pagina.getByTestId('registra');
  await expect(registra).toBeDisabled();

  await pagina.getByTestId('login').fill('Mario Rossi!');
  await pagina.getByTestId('login').blur();
  await expect(pagina.locator('[campoErrore]')).toHaveCount(1);
  await expect(registra).toBeDisabled();
  await pagina.getByTestId('login').fill('mario2');
  await pagina.getByTestId('firstName').fill('Mario');
  await pagina.getByTestId('lastName').fill('Rossi');
  await pagina.getByTestId('email').fill('mario@example.org');
  await pagina.getByTestId('password').fill('abcd');
  await pagina.getByTestId('confirmPassword').fill('abcd');
  await expect(pagina.locator('[campoErrore]')).toHaveCount(0);
  await expect(registra).toBeEnabled();

  // utente gia' registrato: messaggio dedicato, la form resta
  Object.assign(esito, { status: 400, contentType: 'text/plain', body: 'login already in use' });
  await registra.click();
  await expect(pagina.getByTestId('esito-login')).toBeVisible();
  Object.assign(esito, { status: 201, body: '', contentType: 'application/json' });
  await registra.click();
  await expect(pagina.getByTestId('esito-ok')).toBeVisible();
  await expect(pagina.locator('form')).toHaveCount(0);
  expect(inviati).toHaveLength(2);
  expect(inviati[0]).toMatchObject({ login: 'mario2', firstName: 'Mario', lastName: 'Rossi', email: 'mario@example.org', password: 'abcd' });
  expect(inviati[0]).not.toHaveProperty('confirmPassword');
  expect(inviati[0]).toHaveProperty('langKey', 'it');
});
