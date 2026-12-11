import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AccessTokenService } from './access-token.service';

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
