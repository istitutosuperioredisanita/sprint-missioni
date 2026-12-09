import { TestBed } from '@angular/core/testing';

import { AccessTokenService } from './access-token.service';

describe('AccessTokenService (stesso formato di AccessToken in localStorage)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it('set salva access_token ed expires_at in localStorage con la chiave token', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 1, 10, 0) });
    const t = TestBed.inject(AccessTokenService);
    t.set({ access_token: 'abc', expires_in: '3600' });
    const salvato = JSON.parse(localStorage.getItem('token')!);
    expect(salvato).toEqual({ access_token: 'abc', expires_at: new Date(2026, 0, 1, 11, 0).getTime() });
    expect(t.get()).toBe('abc');
    expect(t.getToken()).toBe('abc');
    expect(t.expired()).toBe(false);
  });

  it('dopo la scadenza getToken non lo restituisce piu\', get si\'', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 1, 10, 0) });
    const t = TestBed.inject(AccessTokenService);
    t.set({ access_token: 'abc', expires_in: 60 });
    vi.setSystemTime(new Date(2026, 0, 1, 10, 2));
    expect(t.getToken()).toBeNull();
    expect(t.isExpired()).toBe(true);
    expect(t.expired()).toBe(true);
    expect(t.get()).toBe('abc');
  });

  it('legge il token lasciato dalla versione precedente e lo cancella con remove', () => {
    localStorage.setItem('token', JSON.stringify({ access_token: 'vecchio' }));
    const t = TestBed.inject(AccessTokenService);
    expect(t.get()).toBe('vecchio');
    expect(t.getToken()).toBe('vecchio');
    expect(t.remove()).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(t.get()).toBeNull();
  });

  it('JSON rotto in localStorage: nessun token', () => {
    localStorage.setItem('token', '{');
    expect(TestBed.inject(AccessTokenService).getToken()).toBeNull();
  });
});
