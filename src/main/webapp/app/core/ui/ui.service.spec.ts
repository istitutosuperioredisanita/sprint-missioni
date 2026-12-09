import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

import { DatiMessaggio } from './messaggio-dialog.component';
import { DatiNotifica } from './notifica.component';
import { DURATA_NOTIFICA, UiService } from './ui.service';

describe('UiService (stessi metodi del servizio ui di prima)', () => {
  let ui: UiService;
  const aperte: { data: DatiMessaggio; closeOnNavigation: boolean }[] = [];
  const notifiche: { data: DatiNotifica; duration: number }[] = [];
  beforeEach(() => {
    aperte.length = 0;
    notifiche.length = 0;
    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialog, useValue: { open: (_: unknown, config: { data: DatiMessaggio; closeOnNavigation: boolean }) => aperte.push(config) } },
        { provide: MatSnackBar, useValue: { openFromComponent: (_: unknown, config: { data: DatiNotifica; duration: number }) => notifiche.push(config) } },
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
    expect(notifiche.map((n) => [n.data.testo, n.duration])).toEqual([
      ['Operazione Effettuata', DURATA_NOTIFICA],
      ['fatto', DURATA_NOTIFICA],
    ]);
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
