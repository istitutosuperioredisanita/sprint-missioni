import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessionStorageService } from '../sessione/session-storage.service';
import { SessioneService } from '../sessione/sessione.service';
import { StatoAppService } from '../sessione/stato-app.service';
import { UiService } from '../ui/ui.service';
import { AccessTokenService } from './access-token.service';
import { AuthService } from './auth.service';
import { EventiAuthService } from './eventi-auth.service';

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
