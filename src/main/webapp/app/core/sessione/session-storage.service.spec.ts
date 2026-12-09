import { TestBed } from '@angular/core/testing';

import { SessionStorageService } from './session-storage.service';

describe('SessionStorageService (formato di ngStorage)', () => {
  beforeEach(() => sessionStorage.clear());

  it('salva in JSON con la chiave ngStorage-<nome>', () => {
    const s = TestBed.inject(SessionStorageService);
    s.set('account', { login: 'mario' });
    expect(sessionStorage.getItem('ngStorage-account')).toBe('{"login":"mario"}');
    expect(s.get('account')).toEqual({ login: 'mario' });
  });

  it('all\'avvio rilegge i valori lasciati da ngStorage e ignora quelli rotti', () => {
    sessionStorage.setItem('ngStorage-rowsPerPage', '20');
    sessionStorage.setItem('ngStorage-rotto', '{');
    sessionStorage.setItem('altro', '"x"');
    const s = TestBed.inject(SessionStorageService);
    expect(s.get('rowsPerPage')).toBe(20);
    expect(s.get('rotto')).toBeUndefined();
    expect(s.get('altro')).toBeUndefined();
  });

  it('la lettura restituisce sempre lo stesso oggetto; undefined o remove cancellano', () => {
    const s = TestBed.inject(SessionStorageService);
    const filtri = { anno: 2026 };
    s.set('filtri', filtri);
    expect(s.get('filtri')).toBe(filtri);
    s.set('filtri', undefined);
    expect(sessionStorage.getItem('ngStorage-filtri')).toBeNull();
    s.set('x', 1);
    s.remove('x');
    expect(s.get('x')).toBeUndefined();
    expect(sessionStorage.getItem('ngStorage-x')).toBeNull();
  });

  it('le modifiche fatte sul posto si salvano all\'uscita dalla pagina', () => {
    const s = TestBed.inject(SessionStorageService);
    const filtri: Record<string, number> = { anno: 2025 };
    s.set('filtri', filtri);
    filtri['anno'] = 2026;
    window.dispatchEvent(new Event('beforeunload'));
    expect(sessionStorage.getItem('ngStorage-filtri')).toBe('{"anno":2026}');
  });
});
