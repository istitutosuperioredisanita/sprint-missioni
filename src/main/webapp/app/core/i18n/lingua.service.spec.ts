import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';

import { LinguaService } from './lingua.service';

describe('LinguaService', () => {
  let use: ReturnType<typeof vi.fn>;
  let cambi: Subject<{ lang: string }>;

  beforeEach(() => {
    document.cookie = 'NG_TRANSLATE_LANG_KEY=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    use = vi.fn();
    cambi = new Subject();
    TestBed.configureTestingModule({
      providers: [{ provide: TranslateService, useValue: { use, getCurrentLang: () => 'it', onLangChange: cambi } }],
    });
  });

  it('senza cookie usa l\'italiano', () => {
    TestBed.inject(LinguaService).avvia();
    expect(use).toHaveBeenCalledWith('it');
  });

  it('usa cambia lingua e la salva nel cookie; avvia ignora una lingua salvata fuori elenco', () => {
    const l = TestBed.inject(LinguaService);
    l.usa('en');
    expect(use).toHaveBeenCalledWith('en');
    expect(document.cookie).toContain('NG_TRANSLATE_LANG_KEY=en');
    expect(document.documentElement.lang).toBe('en');
    use.mockClear();
    document.cookie = 'NG_TRANSLATE_LANG_KEY=fr; path=/';
    l.avvia(); // il francese non e' fra le lingue disponibili
    expect(use).toHaveBeenCalledWith('it');
    expect(document.documentElement.lang).toBe('it');
  });

  it('una lingua in elenco salvata nel cookie viene ripristinata (anche l\'inglese)', () => {
    document.cookie = 'NG_TRANSLATE_LANG_KEY=it; path=/';
    TestBed.inject(LinguaService).avvia();
    expect(use).toHaveBeenCalledWith('it');
    document.cookie = 'NG_TRANSLATE_LANG_KEY=en; path=/';
    TestBed.inject(LinguaService).avvia();
    expect(use).toHaveBeenCalledWith('en');
  });

  it('le lingue disponibili sono italiano e inglese', () => {
    expect(TestBed.inject(LinguaService).lingue()).toEqual({ it: 'Italiano', en: 'English' });
  });

  it('osserva avvisa subito e a ogni cambio, fino alla disiscrizione', () => {
    const visti: (string | undefined)[] = [];
    const stop = TestBed.inject(LinguaService).osserva((l) => visti.push(l));
    cambi.next({ lang: 'en' });
    stop();
    cambi.next({ lang: 'it' });
    expect(visti).toEqual(['it', 'en']);
  });
});
