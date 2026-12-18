import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideHttpClient, HttpClient, withInterceptors, HttpContext, HttpEvent, HttpRequest, HttpResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';

import { AccessTokenService } from './access-token.service';
import { AuthService } from './auth.service';
import { EventiAuthService } from './eventi-auth.service';
import { SessionStorageService } from '../sessione/session-storage.service';
import { SessioneService } from '../sessione/sessione.service';
import { StatoAppService } from '../sessione/stato-app.service';
import { UiService } from '../ui/ui.service';
import { authTokenInterceptor, authModuleInterceptor, IGNORA_AUTH_MODULE, RICHIESTA_AUTH } from './interceptors';

describe('AccessTokenService (token nel cookie HttpOnly, in localStorage solo la scadenza)', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('set salva solo la scadenza in localStorage, mai il token', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 1, 10, 0) });
    const t = TestBed.inject(AccessTokenService);
    t.set({ access_token: 'abc', expires_in: '3600' });
    expect(JSON.parse(localStorage.getItem('accesso')!)).toEqual({ expires_at: new Date(2026, 0, 1, 11, 0).getTime() });
    expect(JSON.stringify({ ...localStorage })).not.toContain('abc');
    expect(t.attivo()).toBe(true);
    expect(t.expired()).toBe(false);
  });

  it('dopo la scadenza l\'accesso risulta scaduto ma ancora attivo (serve un nuovo login)', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 1, 10, 0) });
    const t = TestBed.inject(AccessTokenService);
    t.set({ expires_in: 60 });
    vi.setSystemTime(new Date(2026, 0, 1, 10, 2));
    expect(t.expired()).toBe(true);
    expect(t.attivo()).toBe(true);
  });

  it('cancella il token in chiaro lasciato dalla versione precedente', () => {
    localStorage.setItem('token', JSON.stringify({ access_token: 'vecchio', expires_at: Date.now() + 60_000 }));
    const t = TestBed.inject(AccessTokenService);
    expect(localStorage.getItem('token')).toBeNull();
    expect(t.attivo()).toBe(false);
  });

  it('remove dimentica l\'accesso e chiede al backend di cancellare il cookie', () => {
    const t = TestBed.inject(AccessTokenService);
    t.set({ expires_in: 60 });
    expect(t.remove()).toBeNull();
    expect(localStorage.getItem('accesso')).toBeNull();
    expect(t.attivo()).toBe(false);
    const req = http.expectOne('api/logout');
    expect(req.request.method).toBe('POST');
    req.flush(null);
  });

  it('remove(false) non chiama il backend', () => {
    const t = TestBed.inject(AccessTokenService);
    t.set({ expires_in: 60 });
    t.remove(false);
    http.expectNone('api/logout');
    expect(t.attivo()).toBe(false);
  });

  it('JSON rotto in localStorage: nessun accesso', () => {
    localStorage.setItem('accesso', '{');
    expect(TestBed.inject(AccessTokenService).attivo()).toBe(false);
  });
});

describe('authTokenInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([authTokenInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => ctrl.verify());

  const richiesta = (url: string, metodo: 'get' | 'post' = 'get') => {
    (metodo === 'get' ? http.get(url) : http.post(url, {})).subscribe();
    const req = ctrl.expectOne(url);
    req.flush({});
    return req.request.headers;
  };

  it('marca le chiamate del backend con X-Requested-With (richiesto dal backend con il cookie per POST/PUT/DELETE)', () => {
    expect(richiesta('api/rest/ordiniMissione').get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(richiesta('api/rest/ordiniMissione', 'post').get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(richiesta(window.location.origin + '/api/account').get('X-Requested-With')).toBe('XMLHttpRequest');
  });

  it('non aggiunge mai Authorization: il token e\' nel cookie HttpOnly', () => {
    localStorage.setItem('token', JSON.stringify({ access_token: 'T1' }));
    expect(richiesta('api/rest/x').get('Authorization')).toBeNull();
    localStorage.clear();
  });

  it('non tocca le chiamate verso altri host', () => {
    expect(richiesta('https://altro.example.org/x').get('X-Requested-With')).toBeNull();
  });
});

describe('authModuleInterceptor (401/403 delle richieste di autenticazione)', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let eventi: EventiAuthService;
  let stato: StatoAppService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authModuleInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    eventi = TestBed.inject(EventiAuthService);
    stato = TestBed.inject(StatoAppService);
  });
  afterEach(() => ctrl.verify());

  const auth = (ignora = false) => ({ context: new HttpContext().set(RICHIESTA_AUTH, true).set(IGNORA_AUTH_MODULE, ignora) });

  it('le altre richieste non sono toccate', () => {
    const errori: unknown[] = [];
    http.get('api/x').subscribe({ error: (e) => errori.push(e.status) });
    ctrl.expectOne('api/x').flush(null, { status: 401, statusText: 'x' });
    expect(errori).toEqual([401]);
  });

  it('401 (login locale): la richiesta resta in attesa del login e viene ripetuta', () => {
    const richiesto = vi.fn();
    eventi.on('event:auth-loginRequired', richiesto);
    stato.set('salvataggio', true);
    const risposte: unknown[] = [];
    http.get('api/account', auth()).subscribe((r) => risposte.push(r));
    ctrl.expectOne('api/account').flush(null, { status: 401, statusText: 'x' });
    expect(richiesto).toHaveBeenCalledTimes(1);
    expect(stato.get('salvataggio')).toBe(false);
    expect(risposte).toEqual([]);
    eventi.loginConfirmed();
    ctrl.expectOne('api/account').flush({ login: 'mario' });
    expect(risposte).toEqual([{ login: 'mario' }]);
  });

  it('403 con utente Keycloak: evento notAuthorized ed errore a chi chiama', () => {
    const negato = vi.fn();
    eventi.on('event:auth-notAuthorized', negato);
    const errori: unknown[] = [];
    http.get('api/x', auth()).subscribe({ error: (e) => errori.push(e.status) });
    ctrl.expectOne('api/x').flush(null, { status: 403, statusText: 'x' });
    expect(negato).toHaveBeenCalledTimes(1);
    expect(errori).toEqual([403]);
  });

  it('IGNORA_AUTH_MODULE: 401 restituito a chi chiama, nessun evento', () => {
    const richiesto = vi.fn();
    eventi.on('event:auth-loginRequired', richiesto);
    const errori: unknown[] = [];
    http.get('api/x', auth(true)).subscribe({ error: (e) => errori.push(e.status) });
    ctrl.expectOne('api/x').flush(null, { status: 401, statusText: 'x' });
    expect(richiesto).not.toHaveBeenCalled();
    expect(errori).toEqual([401]);
  });
});

describe('AuthService', () => {
  let auth: AuthService;
  let sessione: SessioneService;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: UiService, useValue: { messaggio: vi.fn(), errore: vi.fn() } },
      ],
    });
    auth = TestBed.inject(AuthService);
    sessione = TestBed.inject(SessioneService);
  });

  it('isAuthorized: "*" vale sempre, altrimenti serve il ruolo e un utente collegato', () => {
    expect(auth.isAuthorized('*')).toBe(true);
    expect(auth.isAuthorized(['*'])).toBe(true);
    expect(auth.isAuthorized('ROLE_USER')).toBe(false);
    sessione.create('mario', null, null, null, null, ['ROLE_USER']);
    expect(auth.isAuthorized('ROLE_USER')).toBe(true);
    expect(auth.isAuthorized(['ROLE_ADMIN', 'ROLE_USER'])).toBe(true);
    expect(auth.isAuthorized('ROLE_ADMIN')).toBe(false);
  });

  it('isAuthorizedApp richiede almeno un ruolo', () => {
    expect(auth.isAuthorizedApp()).toBe(false);
    sessione.create('mario', null, null, null, null, []);
    expect(auth.isAuthorizedApp()).toBe(false);
    sessione.create('mario', null, null, null, null, ['ROLE_USER']);
    expect(auth.isAuthorizedApp()).toBe(true);
  });

  it('logout con accesso a password: dimentica l\'accesso (il backend cancella il cookie), cancella l\'account e annuncia loginCancelled', () => {
    const token = TestBed.inject(AccessTokenService);
    const eventi = TestBed.inject(EventiAuthService);
    const stato = TestBed.inject(StatoAppService);
    const storage = TestBed.inject(SessionStorageService);
    const http = TestBed.inject(HttpTestingController);
    vi.spyOn(token, 'attivo').mockReturnValue(true);
    const remove = vi.spyOn(token, 'remove').mockImplementation(() => null);
    const annullato = vi.fn();
    eventi.on('event:auth-loginCancelled', annullato);
    sessione.create('mario', null, null, null, null, ['ROLE_USER']);
    stato.set('authenticated', true);

    auth.logout();

    expect(remove).toHaveBeenCalledWith();
    expect(stato.get('authenticated')).toBe(false);
    expect(storage.get('account')).toBeNull();
    expect(sessione.login).toBeNull();
    expect(annullato).toHaveBeenCalled();
    http.verify();
  });

  it('profileInfo legge api/profile/info', async () => {
    const http = TestBed.inject(HttpTestingController);
    const p = auth.profileInfo();
    http.expectOne('api/profile/info').flush({ keycloakEnabled: true });
    await expect(p).resolves.toEqual({ keycloakEnabled: true });
  });
});

describe('EventiAuthService (ex http-auth-interceptor)', () => {
  let eventi: EventiAuthService;
  beforeEach(() => (eventi = TestBed.inject(EventiAuthService)));

  it('on/broadcast con gli stessi nomi di prima; la funzione restituita smette di ascoltare', () => {
    const ricevuti: unknown[] = [];
    const smetti = eventi.on('event:auth-notAuthorized', (d) => ricevuti.push(d));
    eventi.broadcast('event:auth-notAuthorized', 1);
    smetti();
    eventi.broadcast('event:auth-notAuthorized', 2);
    expect(ricevuti).toEqual([1]);
  });

  it('la richiesta in attesa avvisa loginRequired e riparte dopo loginConfirmed', () => {
    const avvisi: string[] = [];
    eventi.on('event:auth-loginRequired', () => avvisi.push('required'));
    eventi.on('event:auth-loginConfirmed', () => avvisi.push('confirmed'));
    const req = new HttpRequest('GET', 'api/x');
    const next = vi.fn(() => of(new HttpResponse({ body: 'ok' }) as HttpEvent<unknown>));
    const risposte: unknown[] = [];
    eventi.accoda(req, next, null).subscribe((e) => risposte.push((e as HttpResponse<string>).body));
    expect(avvisi).toEqual(['required']);
    expect(next).not.toHaveBeenCalled();
    eventi.loginConfirmed();
    expect(next).toHaveBeenCalledWith(req);
    expect(risposte).toEqual(['ok']);
    expect(avvisi).toEqual(['required', 'confirmed']);
    // il buffer e' vuoto: un secondo login non ripete nulla
    eventi.loginConfirmed();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('loginCancelled abbandona le richieste (o le rifiuta con il motivo)', () => {
    const annullato = vi.fn();
    eventi.on('event:auth-loginCancelled', annullato);
    const errori: unknown[] = [];
    eventi.accoda(new HttpRequest('GET', 'api/a'), () => of(), null).subscribe({ error: (e) => errori.push(e) });
    eventi.loginCancelled(undefined, 'uscita');
    expect(errori).toEqual(['uscita']);
    expect(annullato).toHaveBeenCalledTimes(1);
    const next = vi.fn(() => of());
    eventi.accoda(new HttpRequest('GET', 'api/b'), next, null).subscribe();
    eventi.loginCancelled();
    eventi.loginConfirmed();
    expect(next).not.toHaveBeenCalled();
  });
});
