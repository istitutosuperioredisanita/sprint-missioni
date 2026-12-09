import { computed, Directive, inject, signal, WritableSignal } from '@angular/core';
import { FieldTree } from '@angular/forms/signals';
import { Observable } from 'rxjs';

import { isApplicationError } from '../../core/http/app-error.interceptor';
import { StatoElencoService } from '../../core/elenchi/stato-elenco.service';
import { ExcelExportService } from '../../core/excel/excel-export.service';
import { AccountUtente } from '../../core/modelli/modelli';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';
import { SceltaUtenteLavoro } from '../../shared/utente-lavoro/utente-lavoro.component';

/** Stato salvato aprendo un documento e ripristinato tornando con "Chiudi" (StatoElencoService). */
interface StatoElenco {
  filtri: Record<string, unknown>;
  scelta: SceltaUtenteLavoro | null;
  ricercaEffettuata: boolean;
  pagina: number;
}

/** Campi data dei filtri: in $sessionStorage diventano stringhe e vanno riconvertiti. */
const CAMPI_DATA = ['daData', 'aData', 'daDataMissione', 'aDataMissione'];

/**
 * Comportamento comune degli elenchi di ordini e rimborsi:
 * - dipendente/UO su cui lavorare (app-utente-lavoro);
 * - ricerca con barra "Operazione in corso" e messaggio "nessun risultato";
 * - salvataggio dei filtri all'apertura di un documento e ripristino tornando con "Chiudi".
 */
@Directive()
export abstract class ElencoBase<T extends { id: number }, F extends object> {
  protected readonly ui = inject(UiService);
  protected readonly session = inject(SessioneAppService);
  protected readonly excelService = inject(ExcelExportService);
  private readonly statoElenco = inject(StatoElencoService);

  /** Valori dei filtri (il modello del form) e loro form (signal forms). */
  abstract readonly filtri: WritableSignal<F>;
  abstract readonly modulo: FieldTree<F>;
  /** Valori di partenza dei filtri, ripristinati da "Azzera". */
  protected abstract filtriIniziali(): F;
  protected abstract cerca(): Observable<T[]>;

  /** Dipendente selezionato (per l'utente normale e' lui stesso). */
  readonly account = signal<AccountUtente | null>(null);
  readonly scelta = signal<SceltaUtenteLavoro | null>(null);
  readonly special = signal<boolean | null>(null);
  readonly risultati = signal<T[] | null>(null);
  readonly nessunRisultato = signal(false);
  readonly paginaIniziale = signal(1);
  /** Scelta di UO/dipendente da ripristinare (passata ad app-utente-lavoro). */
  readonly sceltaDaRipristinare: SceltaUtenteLavoro | null;

  /** La ricerca si puo' fare quando l'utente normale e' pronto o l'utente speciale ha scelto la UO. */
  readonly ricercaAbilitata = computed(() => this.special() === false || (this.special() === true && !!this.scelta()?.uo));

  /** L'elenco ha il pulsante "Esporta Excel" (per scaricare ExcelJS in anticipo). */
  protected readonly conExcel: boolean = true;

  private pagina = 1;
  private readonly statoSalvato: StatoElenco | null;

  constructor() {
    this.statoSalvato = this.statoElenco.leggi<StatoElenco>(this.chiaveStato());
    this.sceltaDaRipristinare = this.statoSalvato?.scelta ?? null;
  }

  /**
   * Chiave di StatoElencoService, la stessa che la pagina del documento usa con
   * richiediRipristino. E' un metodo perche' serve nel costruttore, prima dei campi della sottoclasse.
   */
  protected abstract chiaveStato(): string;

  /** Rotta dell'elenco, per tornarci con "Chiudi" dal documento. */
  protected abstract rottaElenco(): string;

  onSpecial(special: boolean): void {
    this.special.set(special);
  }

  onUtente(account: AccountUtente | null): void {
    if (account?.login !== this.account()?.login) this.azzeraRisultati();
    this.account.set(account);
  }

  onScelta(scelta: SceltaUtenteLavoro): void {
    if (scelta.uo !== this.scelta()?.uo) this.azzeraRisultati();
    this.scelta.set(scelta);
    this.ripristinaSePronto();
  }

  /** uid del dipendente scelto dall'utente speciale; null per l'utente normale (lo decide il server). */
  protected userWork(): string | null {
    return this.special() ? (this.scelta()?.persona?.uid ?? null) : null;
  }

  protected uoWork(): string | null {
    return this.special() ? (this.scelta()?.uo ?? null) : null;
  }

  ricerca(pagina = 1): void {
    this.paginaIniziale.set(pagina);
    this.pagina = pagina;
    this.risultati.set(null);
    this.nessunRisultato.set(false);
    this.session.setRootValue('salvataggio', true);
    this.prepara();
    this.cerca().subscribe({
      next: (list) => {
        this.session.setRootValue('salvataggio', false);
        this.risultati.set(list);
        this.nessunRisultato.set(list.length === 0);
        // ExcelJS si scarica in anticipo, quando il browser e' libero: l'export parte subito
        if (list.length > 0 && this.conExcel) this.excelService.precarica();
      },
      error: (err) => {
        this.session.setRootValue('salvataggio', false);
        this.risultati.set(null);
        if (!isApplicationError(err)) this.ui.error('Errore durante la ricerca. Riprovare.');
      },
    });
  }

  /** Prima di ogni ricerca (es. colonne che dipendono dai filtri usati). */
  protected prepara(): void {
    // niente da fare: gli elenchi che ne hanno bisogno lo ridefiniscono
  }

  onPagina(pagina: number): void {
    this.pagina = pagina;
  }

  /** "Azzera": i filtri tornano ai valori di partenza (stati "Tutti", spunte tolte, campi vuoti). */
  azzera(): void {
    this.filtri.set(this.filtriIniziali());
    this.modulo().reset();
  }

  /** Apre il documento salvando i filtri. */
  apri(row: T, percorso: string): void {
    this.statoElenco.salva(this.chiaveStato(), {
      filtri: { ...this.filtri() } as Record<string, unknown>,
      scelta: this.scelta(),
      ricercaEffettuata: this.risultati() !== null,
      pagina: this.pagina,
    } satisfies StatoElenco, this.rottaElenco(), percorso);
    location.hash = `#${percorso}`;
  }

  protected erroreExcel(err: unknown, cosa: string): void {
    console.error(err);
    this.ui.error(`Errore durante l'esportazione in Excel ${cosa}`);
  }

  private azzeraRisultati(): void {
    this.risultati.set(null);
    this.nessunRisultato.set(false);
  }

  private ripristinato = false;

  private ripristinaSePronto(): void {
    const stato = this.statoSalvato;
    if (!stato || this.ripristinato || !this.ricercaAbilitata()) return;
    this.ripristinato = true;
    const filtri = { ...stato.filtri };
    for (const campo of CAMPI_DATA) {
      if (filtri[campo]) filtri[campo] = new Date(filtri[campo] as string);
    }
    this.filtri.update((v) => ({ ...v, ...filtri }));
    if (stato.ricercaEffettuata) this.ricerca(stato.pagina || 1);
  }
}
