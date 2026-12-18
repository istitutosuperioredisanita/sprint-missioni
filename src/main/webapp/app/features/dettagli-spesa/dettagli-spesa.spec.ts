import { TipoPasto, TipoSpesa } from '../../core/modelli/modelli';
import { aServer, centesimi, daServer, dataTestata, euro, tiCdTiSpesa, totale } from './dettagli-spesa.service';
import { applicaTipoSpesaOrdine, ordineDisabilitato } from './ordine-dettagli.component';
import { dettaglioDaForm, dettaglioForm } from './editor-dettaglio';
import { etichettaPasto, rimborsoDisabilitato } from './rimborso-dettagli.component';

type Dettaglio = Parameters<typeof totale>[0][number];
type Missione = Parameters<typeof ordineDisabilitato>[0];

describe('funzioni dei dettagli di spesa', () => {
  it('tiCdTiSpesa segue l\'ordine pasto, km, trasporto, alloggio', () => {
    expect(tiCdTiSpesa({ fl_pasto: true, fl_rimborso_km: true } as TipoSpesa)).toBe('P');
    expect(tiCdTiSpesa({ fl_rimborso_km: true, fl_trasporto: true } as TipoSpesa)).toBe('R');
    expect(tiCdTiSpesa({ fl_trasporto: true } as TipoSpesa)).toBe('T');
    expect(tiCdTiSpesa({ fl_alloggio: true } as TipoSpesa)).toBe('A');
    expect(tiCdTiSpesa({} as TipoSpesa)).toBe('N');
  });

  it('daServer e aServer convertono gg/mm/aaaa senza fusi orari', () => {
    const d = daServer('05/03/2026')!;
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 2, 5]);
    expect(aServer(d)).toBe('05/03/2026');
    expect(daServer('')).toBeNull();
    expect(aServer(null)).toBeNull();
    expect(aServer(new Date('x'))).toBeNull();
  });

  it('dataTestata accetta gg/mm/aaaa o ISO', () => {
    expect(dataTestata('01/02/2026')).toBe('01/02/2026');
    expect(dataTestata('2026-02-01T10:00:00')).toBe('01/02/2026');
    expect(dataTestata(undefined)).toBe('');
  });

  it('euro formatta in italiano e tratta i vuoti come zero', () => {
    expect(euro(12345.5)).toMatch(/12\.345,50\s€/);
    expect(euro(null)).toMatch(/0,00\s€/);
    // separatore delle migliaia anche sotto 10.000
    expect(euro(1234.5)).toMatch(/^1\.234,50\s€$/);
  });

  it('totale somma le righe filtrate e la riga in inserimento', () => {
    const righe = [{ importoEuro: 10, pasto: true }, { importoEuro: 5.5 }] as Dettaglio[];
    expect(totale(righe, null)).toBe(15.5);
    expect(totale(righe, { importoEuro: 2 } as Dettaglio)).toBe(17.5);
    expect(totale(righe, null, (d) => !!d.pasto)).toBe(10);
    expect(centesimi(0.1 + 0.2)).toBe(0.3);
  });

  it('applicaTipoSpesaOrdine copia i flag del tipo scelto', () => {
    const tipi = [{ cd_ti_spesa: 'TAXI', ds_ti_spesa: 'Taxi', fl_trasporto: true, fl_giustificativo_richiesto: true }] as TipoSpesa[];
    const d = { importoEuro: 3 } as Dettaglio;
    const r = applicaTipoSpesaOrdine(d, tipi, 'TAXI');
    expect(r).toMatchObject({ dsTiSpesa: 'Taxi', giustificativo: 'S', trasporto: true, tiCdTiSpesa: 'T', cdTiSpesa: 'TAXI', importoEuro: 3 });
    expect(applicaTipoSpesaOrdine(d, tipi, 'ALTRO')).toBe(d);
    expect(applicaTipoSpesaOrdine(d, tipi, undefined)).toBe(d);
  });

  it('ordine e rimborso in sola lettura secondo stato e flusso', () => {
    expect(ordineDisabilitato(null)).toBe(true); // non ancora caricato: sola lettura
    expect(ordineDisabilitato({ stato: 'INS' } as Missione)).toBe(false);
    expect(ordineDisabilitato({ stato: 'INS', statoFlusso: 'APP' } as Missione)).toBe(true);
    expect(ordineDisabilitato({ stato: 'CON' } as Missione)).toBe(true);
    expect(rimborsoDisabilitato({ stato: 'INS' } as Missione)).toBe(false);
    expect(rimborsoDisabilitato({ stato: 'DEF' } as Missione)).toBe(true);
    expect(rimborsoDisabilitato({ stato: 'CON', stateFlows: 'FIRMATO' } as Missione)).toBe(true);
    // come l'ordine: solo "Inserito" e' modificabile, anche con la firma del rimborso ancora aperta
    expect(rimborsoDisabilitato({ stato: 'CON', stateFlows: 'INSERITO' } as Missione)).toBe(true);
    expect(rimborsoDisabilitato({ stato: 'INS', statoFlusso: 'APP' } as Missione)).toBe(true);
    // documento non ancora caricato: sola lettura
    expect(rimborsoDisabilitato(null)).toBe(true);
  });

  it('etichettaPasto', () => {
    expect(etichettaPasto({ cd_ti_pasto: 'PRANZO', limite_max_pasto: 22.26 } as TipoPasto)).toMatch(/^PRANZO - Limite di spesa: 22,26\s€$/);
  });
});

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
