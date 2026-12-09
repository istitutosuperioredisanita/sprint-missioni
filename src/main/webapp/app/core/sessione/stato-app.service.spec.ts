import { effect } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { StatoAppService } from './stato-app.service';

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
