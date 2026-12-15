import { TestBed } from '@angular/core/testing';

import { DURATA_NOTIFICA, NotificheService } from './notifiche.service';

describe('NotificheService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('una notifica alla volta, chiusa dopo 6 secondi', () => {
    const s = TestBed.inject(NotificheService);
    s.mostra('primo');
    s.mostra('secondo');
    expect(s.corrente()?.testo).toBe('secondo');
    vi.advanceTimersByTime(DURATA_NOTIFICA - 1);
    expect(s.corrente()?.testo).toBe('secondo');
    vi.advanceTimersByTime(1);
    expect(s.corrente()).toBeNull();
  });

  it('chiudi con id: non chiude una notifica piu\' recente', () => {
    const s = TestBed.inject(NotificheService);
    s.mostra('primo');
    const vecchia = s.corrente()!.id;
    s.mostra('secondo');
    s.chiudi(vecchia);
    expect(s.corrente()?.testo).toBe('secondo');
    s.chiudi();
    expect(s.corrente()).toBeNull();
  });
});
