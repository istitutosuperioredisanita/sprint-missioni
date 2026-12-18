import { HttpClient, HttpContext, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { RICHIESTA_AUTH } from '../auth/interceptors';
import { SessioneAppService } from '../sessione/sessione-app.service';
import { UiService } from '../ui/ui.service';
import { appErrorInterceptor, isApplicationError } from './app-error.interceptor';
import { limitaConcorrenza } from './limita-concorrenza';

describe('appErrorInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  const ui = { error: vi.fn() };
  const sessione = { broadcast: vi.fn() };
  beforeEach(() => {
    ui.error.mockReset();
    sessione.broadcast.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([appErrorInterceptor])),
        provideHttpClientTesting(),
        { provide: UiService, useValue: ui },
        { provide: SessioneAppService, useValue: sessione },
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => ctrl.verify());

  const errore = (url: string, status: number, body: string | object | null, context?: HttpContext) => {
    let ricevuto: unknown;
    http.get(url, { context }).subscribe({ error: (e) => (ricevuto = e) });
    ctrl.expectOne(url).flush(body, { status, statusText: 'x' });
    return ricevuto;
  };

  it('mostra in finestra i messaggi applicativi del server (anche se il corpo e\' testo JSON)', () => {
    errore('api/a', 500, { isFromApplication: true, message: 'Importo non valido' });
    errore('api/b', 412, JSON.stringify({ isFromApplication: true, message: 'Dati mancanti' }));
    expect(ui.error.mock.calls).toEqual([['Importo non valido'], ['Dati mancanti']]);
  });

  it('non mostra errori non applicativi o con stati non previsti', () => {
    errore('api/a', 500, { message: 'stack trace' });
    errore('api/b', 404, { isFromApplication: true, message: 'x' });
    errore('api/c', 500, 'testo libero');
    expect(ui.error).not.toHaveBeenCalled();
  });

  it('401: manda al login, tranne per oauth/token e per le richieste dell\'autenticazione', () => {
    errore('api/a', 401, null);
    errore('oauth/token', 401, null);
    errore('api/account', 401, null, new HttpContext().set(RICHIESTA_AUTH, true));
    expect(sessione.broadcast).toHaveBeenCalledTimes(1);
    expect(sessione.broadcast.mock.calls[0][0]).toBe('event:auth-loginRequired');
  });

  it('isApplicationError riconosce gli errori gia\' mostrati', () => {
    expect(isApplicationError(new HttpErrorResponse({ error: { isFromApplication: true } }))).toBe(true);
    expect(isApplicationError(new HttpErrorResponse({ error: '{"isFromApplication":true}' }))).toBe(true);
    expect(isApplicationError(new HttpErrorResponse({ error: 'no' }))).toBe(false);
    expect(isApplicationError(new Error('x'))).toBe(false);
  });
});

describe('limitaConcorrenza', () => {
  it('non supera il massimo e restituisce i risultati nell\'ordine giusto', async () => {
    const coda = limitaConcorrenza(2);
    let attive = 0;
    let massimoVisto = 0;
    const lavoro = (n: number) =>
      coda(async () => {
        attive++;
        massimoVisto = Math.max(massimoVisto, attive);
        await new Promise((r) => setTimeout(r, 5));
        attive--;
        return n * 10;
      });
    const risultati = await Promise.all([1, 2, 3, 4, 5].map(lavoro));
    expect(risultati).toEqual([10, 20, 30, 40, 50]);
    expect(massimoVisto).toBe(2);
  });

  it('un errore non blocca la coda', async () => {
    const coda = limitaConcorrenza(1);
    const primo = coda(() => Promise.reject(new Error('no')));
    const secondo = coda(() => Promise.resolve('ok'));
    await expect(primo).rejects.toThrow('no');
    await expect(secondo).resolves.toBe('ok');
  });
});
