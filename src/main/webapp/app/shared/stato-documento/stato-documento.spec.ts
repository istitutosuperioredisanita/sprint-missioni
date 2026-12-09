import {
  aspettoStatoDocumento,
  codiceFlussoDaTesto,
  iconaFlusso,
  iconaFlussoTesto,
  iconaStato,
  passoDocumento,
  respingimento,
  statoRespinto,
  tonoFlusso,
  tonoFlussoTesto,
  tonoStato,
} from './stato-documento';

describe('stato-documento', () => {
  it('tono e icona dello stato del documento', () => {
    expect(tonoStato('INS')).toBe('neutro');
    expect(tonoStato('CON')).toBe('confermato');
    expect(tonoStato('INR')).toBe('attesa');
    expect(tonoStato('DEF')).toBe('ok');
    expect(tonoStato('ANA')).toBe('errore');
    expect(tonoStato(undefined)).toBe('neutro');
    expect(iconaStato('DEF')).toBe('verified');
    expect(iconaStato('XYZ')).toBe('radio_button_unchecked');
  });

  it('tono e icona del flusso di firma', () => {
    expect(tonoFlusso('INV')).toBe('attesa');
    expect(tonoFlusso('APP')).toBe('ok');
    expect(tonoFlusso('RUS')).toBe('errore');
    expect(tonoFlusso('INS')).toBe('neutro');
    expect(iconaFlusso('RUO')).toBe('report');
  });

  it('passo del percorso: inserito, confermato, alla firma, approvato; annullato = -1', () => {
    expect(passoDocumento('INS', 'INS')).toBe(0);
    expect(passoDocumento('INS', 'RUO')).toBe(0);
    expect(passoDocumento('INR', 'INS')).toBe(0);
    expect(passoDocumento('CON', 'INS')).toBe(1);
    expect(passoDocumento('CON', 'INV')).toBe(2);
    expect(passoDocumento('CON', 'FPF')).toBe(2);
    expect(passoDocumento('CON', 'APP')).toBe(3);
    expect(passoDocumento('DEF', 'APP')).toBe(3);
    expect(passoDocumento('ANN', 'INS')).toBe(-1);
    expect(passoDocumento('DEF', 'ANN')).toBe(-1);
  });

  it('codice del flusso dal testo: descrizione del server o chiave di traduzione', () => {
    expect(codiceFlussoDaTesto('Non Inviato')).toBe('INS');
    expect(codiceFlussoDaTesto('NON INVIATO')).toBe('INS');
    expect(codiceFlussoDaTesto('Non\u00a0Inviato')).toBe('INS');
    expect(codiceFlussoDaTesto(' Non  Inviato ')).toBe('INS');
    expect(codiceFlussoDaTesto('missione.form.stato-flusso.INS')).toBe('INS');
    expect(codiceFlussoDaTesto('missione.form.stato-flusso.FPF')).toBe('FPF');
    expect(codiceFlussoDaTesto('Prima Firma Effettuata')).toBe('FPF');
    expect(codiceFlussoDaTesto('Alla Firma Uo Spesa')).toBe('INV');
    expect(codiceFlussoDaTesto('Inviato')).toBe('INV');
    expect(codiceFlussoDaTesto('missione.form.stato-flows.FIRMA UO')).toBe('INV');
    expect(codiceFlussoDaTesto('missione.form.stato-rimborso-flows.FIRMA SPESA RIMBORSO')).toBe('INV');
    expect(codiceFlussoDaTesto('missione.form.stato-flows.FIRMATO')).toBe('APP');
    expect(codiceFlussoDaTesto('Approvato')).toBe('APP');
    expect(codiceFlussoDaTesto('Respinto da Uo')).toBe('RUO');
    expect(codiceFlussoDaTesto('missione.form.stato-flows.RESPINTO UO')).toBe('RUO');
    expect(codiceFlussoDaTesto('missione.form.stato-flows.ANNULLATO')).toBe('ANN');
    expect(codiceFlussoDaTesto('')).toBeNull();
    expect(codiceFlussoDaTesto(undefined)).toBeNull();
  });

  it('"Non inviato" ha sempre lo stesso aspetto: grigio con l\'orologio, come con il codice INS', () => {
    for (const testo of ['Non Inviato', 'NON INVIATO', 'Non\u00a0Inviato', 'missione.form.stato-flusso.INS']) {
      expect(tonoFlussoTesto(testo)).toBe('neutro');
      expect(iconaFlussoTesto(testo)).toBe('schedule');
    }
    expect(tonoFlusso('INS')).toBe('neutro');
    expect(iconaFlusso('INS')).toBe('schedule');
  });

  it('tono e icona dal testo del flusso (descrizione del server o chiave di traduzione)', () => {
    expect(tonoFlussoTesto('Alla Firma Uo Spesa')).toBe('attesa');
    expect(tonoFlussoTesto('missione.form.stato-flows.FIRMATO')).toBe('ok');
    expect(tonoFlussoTesto('Respinto da Uo')).toBe('errore');
    expect(tonoFlussoTesto('missione.form.stato-flows.ANNULLATO')).toBe('errore');
    expect(tonoFlussoTesto(undefined)).toBe('neutro');
    expect(iconaFlussoTesto('Annullato')).toBe('block');
    expect(iconaFlussoTesto('Respinto da Uo')).toBe('report');
    expect(iconaFlussoTesto('Alla Firma Uo')).toBe('forward_to_inbox');
  });
});

describe('respingimento', () => {
  it('riconosce il documento respinto in firma o dal validatore', () => {
    expect(respingimento({ stato: 'INS', statoFlusso: 'INS', noteRespingi: 'Manca il CUP' })).toBeNull();
    expect(respingimento({ stato: 'INS', statoFlusso: 'RUS' })).toBe('firma');
    expect(respingimento({ stato: 'INS', statoFlusso: 'RUO' })).toBeNull();
    expect(respingimento({ stato: 'CON', statoFlusso: 'RUO', noteRespingi: 'x' })).toBeNull();
    expect(respingimento(null)).toBeNull();
  });

  it('stato respinto in rosso con la sua descrizione', () => {
    expect(statoRespinto({ stato: 'INS', statoFlusso: 'RUS', decodeStatoFlusso: 'Respinto da Uo Spesa' })).toBe('Respinto da Uo Spesa');
    expect(statoRespinto({ stato: 'INS', statoFlusso: 'RUS' })).toBe('missione.form.stato-flusso.RUS');
    expect(statoRespinto({ stato: 'INS', statoFlusso: 'INS', noteRespingi: 'x' })).toBeNull();
    expect(statoRespinto({ stato: 'INS' })).toBeNull();
    expect(aspettoStatoDocumento({ stato: 'INS', noteRespingi: 'x' })).toEqual({ tono: 'neutro', icona: 'edit_note' });
    expect(aspettoStatoDocumento({ stato: 'INS', statoFlusso: 'RUS' })).toEqual({ tono: 'errore', icona: 'report' });
    expect(aspettoStatoDocumento({ stato: 'INS' })).toEqual({ tono: 'neutro', icona: 'edit_note' });
  });
});
