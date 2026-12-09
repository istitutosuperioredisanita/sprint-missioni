import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { StatoAppService } from '../sessione/stato-app.service';
import { authModuleInterceptor, IGNORA_AUTH_MODULE, RICHIESTA_AUTH } from './auth-module.interceptor';
import { EventiAuthService } from './eventi-auth.service';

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
