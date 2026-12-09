import { filtraTipiSpesa } from './select-tipo-spesa.component';

describe('filtraTipiSpesa', () => {
  const tipi = [
    { cd_ti_spesa: 'TRE', ds_ti_spesa: 'Treno' },
    { cd_ti_spesa: 'KM', ds_ti_spesa: 'Indennità chilometrica' },
    { cd_ti_spesa: 'ALB', ds_ti_spesa: 'Albergo' },
  ] as never[];

  it('cerca nella descrizione e nel codice, senza badare a maiuscole e accenti', () => {
    expect(filtraTipiSpesa(tipi, 'INDENNITA').map((t: { cd_ti_spesa: string }) => t.cd_ti_spesa)).toEqual(['KM']);
    expect(filtraTipiSpesa(tipi, 'alb').map((t: { cd_ti_spesa: string }) => t.cd_ti_spesa)).toEqual(['ALB']);
    expect(filtraTipiSpesa(tipi, '')).toHaveLength(3);
  });

  it('il tipo scelto resta sempre in elenco', () => {
    expect(filtraTipiSpesa(tipi, 'treno', 'ALB').map((t: { cd_ti_spesa: string }) => t.cd_ti_spesa)).toEqual(['TRE', 'ALB']);
  });
});
