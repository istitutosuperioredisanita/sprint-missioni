import { TestBed } from '@angular/core/testing';

import { SessioneService } from './sessione.service';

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
