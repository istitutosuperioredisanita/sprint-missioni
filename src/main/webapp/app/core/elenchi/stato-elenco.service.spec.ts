import { TestBed } from '@angular/core/testing';

import { SessioneAppService } from '../sessione/sessione-app.service';
import { StatoElencoService } from './stato-elenco.service';

describe('StatoElencoService (filtri ripristinati con "Chiudi")', () => {
  let stato: StatoElencoService;
  const memoria = new Map<string, unknown>();
  beforeEach(() => {
    memoria.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SessioneAppService,
          useValue: {
            storageGet: (k: string) => memoria.get(k),
            storageSet: (k: string, v: unknown) => memoria.set(k, v),
            storageRemove: (k: string) => memoria.delete(k),
          },
        },
      ],
    });
    stato = TestBed.inject(StatoElencoService);
  });
  afterEach(() => vi.useRealTimers());

  it('senza "Chiudi" i filtri salvati non si ripristinano (e vengono cancellati)', () => {
    stato.salva('elencoOrdini', { anno: 2026 });
    expect(stato.leggi('elencoOrdini')).toBeNull();
    expect(memoria.size).toBe(0);
  });

  it('dopo "Chiudi" si ripristinano una volta sola', () => {
    stato.salva('elencoOrdini', { anno: 2026 });
    stato.richiediRipristino('elencoOrdini');
    expect(stato.leggi('elencoOrdini')).toEqual({ anno: 2026 });
    expect(stato.leggi('elencoOrdini')).toBeNull();
  });

  it('la richiesta di ripristino vale 30 secondi', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 1, 10, 0, 0) });
    stato.salva('elenco', { x: 1 });
    stato.richiediRipristino('elenco');
    vi.setSystemTime(new Date(2026, 0, 1, 10, 0, 31));
    expect(stato.leggi('elenco')).toBeNull();
  });

  it('"Chiudi" senza filtri salvati non fa nulla; salvare annulla una richiesta precedente', () => {
    stato.richiediRipristino('vuoto');
    expect(memoria.size).toBe(0);
    stato.salva('e', { a: 1 });
    stato.richiediRipristino('e');
    stato.salva('e', { a: 2 });
    expect(stato.leggi('e')).toBeNull();
  });
});
