import { TestBed } from '@angular/core/testing';
import { effect } from '@angular/core';

import { SessionStorageService } from './session-storage.service';
import { SessioneService } from './sessione.service';
import { StatoAppService } from './stato-app.service';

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

describe('SessioneService', () => {
  let s: SessioneService;
  beforeEach(() => (s = TestBed.inject(SessioneService)));

  it('create usa i valori predefiniti di Session', () => {
    s.create('mario.rossi');
    expect(s.login).toBe('mario.rossi');
    expect(s.firstName).toBe('NOME');
    expect(s.lastName).toBe('COGNOME');
    expect(s.codice_uo).toBe('ZZZZZZ');
    expect(s.struttura_appartenenza).toBe('ZZZ.ZZZ');
    expect(s.indirizzo_completo_residenza).toBeNull();
  });

  it('compone indirizzo completo, ripulisce il profilo e calcola abilitatoRendereDefinitivo', () => {
    s.create('u', '123', 'Mario', 'Rossi', 'm@r.it', ['ROLE_USER'], false,
      [{ codice_uo: '001', rendi_definitivo: 'N' }, { codice_uo: '002', rendi_definitivo: 'S' }],
      false, 'RSSMRA', null, null, 'Roma', 'Via Roma', '10', '00100', 'RM', '  RICERCATORE ', 'STR', 'SEDE', 'UO1', 'III');
    expect(s.indirizzo_completo_residenza).toBe('Via Roma 10');
    expect(s.profilo).toBe('RICERCATORE');
    expect(s.codice_uo).toBe('UO1');
    expect(s.abilitatoRendereDefinitivo).toBe(true);
  });

  it('senza numero civico usa solo l\'indirizzo', () => {
    s.create('u', null, null, null, null, null, null, null, null, null, null, null, null, 'Via Po');
    expect(s.indirizzo_completo_residenza).toBe('Via Po');
    expect(s.abilitatoRendereDefinitivo).toBeNull();
  });

  it('invalidate azzera i dati e la versione cresce a ogni modifica', () => {
    const v0 = s.versione;
    s.create('u', null, null, null, null, ['ROLE_USER']);
    expect(s.versione).toBe(v0 + 1);
    s.invalidate();
    expect(s.versione).toBeGreaterThan(v0 + 1);
    expect(s.login).toBeNull();
    expect(s.userRoles).toBeNull();
  });
});

describe('StatoAppService', () => {
  let stato: StatoAppService;
  beforeEach(() => (stato = TestBed.inject(StatoAppService)));

  it('get/set e signal del valore', () => {
    expect(stato.get('authenticated')).toBeUndefined();
    const valore = stato.valore<boolean>('authenticated');
    stato.set('authenticated', true);
    expect(stato.get('authenticated')).toBe(true);
    expect(valore()).toBe(true);
  });

  it('watch parte subito, poi a ogni cambio; non per lo stesso valore; si puo\' smettere', () => {
    const visti: unknown[] = [];
    stato.set('salvataggio', false);
    const smetti = stato.watch('salvataggio', (v) => visti.push(v));
    stato.set('salvataggio', true);
    stato.set('salvataggio', true);
    stato.set('salvataggio', false);
    smetti();
    stato.set('salvataggio', true);
    expect(visti).toEqual([false, true, false]);
  });

  it('il signal notifica anche se si riassegna lo stesso oggetto modificato', () => {
    const account = { login: 'a' };
    stato.set('account', account);
    const s = stato.valore<{ login: string }>('account');
    const nomi: (string | undefined)[] = [];
    const eff = TestBed.runInInjectionContext(() => effect(() => nomi.push(s()?.login)));
    TestBed.tick();
    account.login = 'b';
    stato.set('account', account);
    TestBed.tick();
    eff.destroy();
    expect(nomi).toEqual(['a', 'b']);
  });
});
