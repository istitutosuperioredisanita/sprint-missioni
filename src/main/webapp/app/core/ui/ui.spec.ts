import { Dialog } from '@angular/cdk/dialog';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';

import { AnnunciService } from './annunci.service';
import { DURATA_NOTIFICA, NotificheService } from './notifiche.service';
import { UiService } from './ui.service';
import { DatiMessaggio } from './messaggio-dialog.component';
import { titoloFinestra } from './titolo-pagina.service';

describe('AnnunciService', () => {
  let annunciati: string[];
  let servizio: AnnunciService;

  beforeEach(() => {
    vi.useFakeTimers();
    annunciati = [];
    TestBed.configureTestingModule({
      providers: [{ provide: LiveAnnouncer, useValue: { announce: (t: string) => (annunciati.push(t), Promise.resolve()) } }],
    });
    servizio = TestBed.inject(AnnunciService);
  });

  afterEach(() => vi.useRealTimers());

  it('un messaggio senza pagina in attesa si annuncia subito', () => {
    servizio.annuncia('2 risultati');
    expect(annunciati).toEqual(['2 risultati']);
  });

  it('il titolo della pagina si annuncia dopo l attesa, con l ultimo testo', () => {
    servizio.annunciaPagina('Auto di', 400);
    vi.advanceTimersByTime(200);
    servizio.annunciaPagina('Auto di Rossi Mario', 400);
    vi.advanceTimersByTime(399);
    expect(annunciati).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(annunciati).toEqual(['Auto di Rossi Mario']);
  });

  it('un messaggio arrivato mentre il titolo e in attesa si annuncia insieme al titolo', () => {
    servizio.annunciaPagina('Elenco ordini di missione', 400);
    servizio.annuncia('2 risultati');
    expect(annunciati).toEqual([]);
    vi.advanceTimersByTime(400);
    expect(annunciati).toEqual(['Elenco ordini di missione. 2 risultati']);
    servizio.annuncia('Nessun risultato');
    expect(annunciati.at(-1)).toBe('Nessun risultato');
  });
});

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

describe('titoloFinestra', () => {
  it('mette la pagina prima del nome dell applicazione', () => {
    expect(titoloFinestra('Elenco ordini di missione', 'Missioni')).toBe('Elenco ordini di missione - Missioni');
  });

  it('toglie spazi e a capo in piu', () => {
    expect(titoloFinestra('  Auto di Rossi\n   Mario ', 'Missioni')).toBe('Auto di Rossi Mario - Missioni');
  });

  it('senza pagina, o con la pagina uguale all applicazione, resta il nome dell applicazione', () => {
    expect(titoloFinestra(null, 'Missioni')).toBe('Missioni');
    expect(titoloFinestra('   ', 'Missioni')).toBe('Missioni');
    expect(titoloFinestra('Missioni', 'Missioni')).toBe('Missioni');
  });
});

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
