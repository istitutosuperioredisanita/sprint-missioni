import { TestBed } from '@angular/core/testing';
import { Dialog } from '@angular/cdk/dialog';

import { DatiMessaggio } from './messaggio-dialog.component';
import { NotificheService } from './notifiche.service';
import { DURATA_NOTIFICA, UiService } from './ui.service';

describe('UiService (stessi metodi del servizio ui di prima)', () => {
  let ui: UiService;
  const aperte: { data: DatiMessaggio; closeOnNavigation: boolean }[] = [];
  const notifiche: { testo: string }[] = [];
  beforeEach(() => {
    aperte.length = 0;
    notifiche.length = 0;
    TestBed.configureTestingModule({
      providers: [
        { provide: Dialog, useValue: { open: (_: unknown, config: { data: DatiMessaggio; closeOnNavigation: boolean }) => aperte.push(config) } },
        { provide: NotificheService, useValue: { mostra: (testo: string) => notifiche.push({ testo }) } },
      ],
    });
    ui = TestBed.inject(UiService);
  });

  it('titoli e tipi dei messaggi: errori e avvisi sono finestre', () => {
    ui.message('m');
    ui.error('e');
    expect(aperte.map((c) => [c.data.tipo, c.data.titolo, c.data.contenuto, !!c.data.conferma])).toEqual([
      ['messaggio', 'Messaggio', 'm', false],
      ['errore', 'Errore', 'e', false],
    ]);
    // il messaggio resta aperto cambiando pagina
    expect(aperte.every((c) => c.closeOnNavigation === false)).toBe(true);
  });

  it('gli esiti positivi sono una notifica che non blocca la pagina, non una finestra', () => {
    ui.ok();
    ui.ok_message('fatto');
    expect(aperte).toEqual([]);
    expect(notifiche.map((n) => n.testo)).toEqual(['Operazione Effettuata', 'fatto']);
    expect(DURATA_NOTIFICA).toBe(6000);
  });

  it('confirm e confirmCRUD: la callback riceve l\'oggetto solo se valorizzato', () => {
    const cb = vi.fn();
    ui.confirm('Sicuro?', cb);
    ui.confirmCRUD('Elimino?', cb, { id: 3 });
    ui.confirmCRUD('Elimino?', cb, null);
    expect(aperte.map((c) => c.data.titolo)).toEqual(['Richiesta', 'Richiesta', 'Richiesta']);
    aperte.forEach((c) => c.data.conferma!());
    expect(cb.mock.calls).toEqual([[], [{ id: 3 }], []]);
  });
});
