import { dettaglioDaForm, dettaglioForm } from './editor-dettaglio';

describe('editor-dettaglio', () => {
  it('i campi scritti a mano sono sempre presenti nel form', () => {
    const f = dettaglioForm({ id: 3, cdTiSpesa: 'ALB', kmPercorsi: 12 });
    expect(f).toMatchObject({ id: 3, cdTiSpesa: 'ALB', dsSpesa: '', importoEuro: null, kmPercorsi: '12', localitaSpostamento: '' });
  });

  it('i testi lasciati vuoti non arrivano al server come stringhe vuote', () => {
    const d = dettaglioDaForm(dettaglioForm({ id: 3, importoEuro: 10 }));
    expect(d.dsSpesa).toBeUndefined();
    expect(d.kmPercorsi).toBeNull();
    expect(d.localitaSpostamento).toBeNull();
    expect(d.importoEuro).toBe(10);
  });

  it('i testi compilati restano come scritti', () => {
    const d = dettaglioDaForm({ ...dettaglioForm({}), dsSpesa: 'Taxi', kmPercorsi: '40', localitaSpostamento: 'Roma' });
    expect(d).toMatchObject({ dsSpesa: 'Taxi', kmPercorsi: '40', localitaSpostamento: 'Roma' });
  });
});
