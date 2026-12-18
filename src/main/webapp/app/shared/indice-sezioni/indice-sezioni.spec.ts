import { mancantiPerSezione, mancantiVoce } from './indice-sezioni.component';

describe('mancantiPerSezione', () => {
  const sezioni = { 'sezione-dati': ['#a', '#b'], 'sezione-spese': ['#c'] };

  it('conta i campi mancanti di ciascuna sezione, zero per quelle complete', () => {
    expect(mancantiPerSezione([{ campo: '#a' }, { campo: '#b' }], sezioni)).toEqual({ 'sezione-dati': 2, 'sezione-spese': 0 });
  });

  it('ignora i campi che non stanno in nessuna sezione', () => {
    expect(mancantiPerSezione([{ campo: '#z' }, { campo: '#c' }], sezioni)).toEqual({ 'sezione-dati': 0, 'sezione-spese': 1 });
  });
});

describe('mancantiVoce', () => {
  it('in un documento modificabile mostra il conteggio, zero compreso (spunta verde)', () => {
    expect(mancantiVoce(2, true)).toBe(2);
    expect(mancantiVoce(0, true)).toBe(0);
  });

  it('in un documento non modificabile la spunta verde c\'e\' se e\' tutto compilato, altrimenti niente conteggio', () => {
    expect(mancantiVoce(0, false)).toBe(0);
    expect(mancantiVoce(3, false)).toBeUndefined();
  });
});
