import { TranslateService } from '@ngx-translate/core';

import { campiObbligatoriMancanti, erroreDi, perTestid } from './riepilogo-errori.component';

/** TranslateService minimo: restituisce la chiave con i parametri, per vedere cosa viene chiesto. */
const translate = {
  instant: (chiave: string, parametri?: Record<string, unknown>) => `${chiave}|${parametri?.['campo'] ?? ''}`,
} as unknown as TranslateService;

describe('campiObbligatoriMancanti', () => {
  it('segnala solo i campi attivi e vuoti, nell\'ordine dato, con l\'etichetta senza asterisco', () => {
    const errori = campiObbligatoriMancanti(
      [
        { campo: perTestid('destinazione'), etichetta: 'Destinazione*', valore: '  ' },
        { campo: perTestid('oggetto'), etichetta: 'Oggetto*', valore: 'Convegno' },
        { campo: perTestid('nazione'), etichetta: 'Nazione*', valore: null, attivo: false },
        { campo: perTestid('importo'), etichetta: 'Importo €*', valore: 0 },
        { campo: perTestid('data-inizio'), etichetta: 'Data Inizio *', valore: undefined },
      ],
      translate,
    );
    expect(errori).toEqual([
      { campo: '[data-testid="destinazione"]', messaggio: 'riepilogo-errori.obbligatorio|Destinazione' },
      { campo: '[data-testid="data-inizio"]', messaggio: 'riepilogo-errori.obbligatorio|Data Inizio' },
    ]);
  });

  it('erroreDi trova il messaggio del campo o null', () => {
    const errori = [{ campo: perTestid('oggetto'), messaggio: 'Oggetto: campo obbligatorio' }];
    expect(erroreDi(errori, perTestid('oggetto'))).toBe('Oggetto: campo obbligatorio');
    expect(erroreDi(errori, perTestid('destinazione'))).toBeNull();
  });
});
