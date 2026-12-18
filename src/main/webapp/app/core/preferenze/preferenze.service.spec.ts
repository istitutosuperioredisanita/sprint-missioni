import { PreferenzeService } from './preferenze.service';

describe('PreferenzeService', () => {
  beforeEach(() => localStorage.clear());

  it('salva e rilegge le preferenze, anche da un\'altra istanza (altra scheda o nuova sessione)', () => {
    new PreferenzeService().salva('righePerPagina', 20);
    expect(new PreferenzeService().leggi<number>('righePerPagina')).toBe(20);
  });

  it('null o undefined tolgono la preferenza', () => {
    const p = new PreferenzeService();
    p.salva('ordinamento.elenco-ordini', { id: 'data', verso: 'desc' });
    p.salva('ordinamento.elenco-ordini', null);
    expect(p.leggi('ordinamento.elenco-ordini')).toBeUndefined();
  });

  it('un valore rovinato in localStorage non blocca la pagina', () => {
    localStorage.setItem('missioni.preferenze', '{rotto');
    expect(new PreferenzeService().leggi('righePerPagina')).toBeUndefined();
  });
});
