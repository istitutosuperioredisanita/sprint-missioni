import { AnnunciService } from '../../core/ui/annunci.service';
import { afterNextRender, computed, Directive, inject, Injector, signal, WritableSignal } from '@angular/core';
import { FieldTree } from '@angular/forms/signals';
import { TranslateService } from '@ngx-translate/core';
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
  /** Posizione di scorrimento e documento aperto: tornando, la pagina si riposiziona e la riga si evidenzia. */
  scorrimento?: number;
  idAperto?: number;
}

/** Filtro usato nell'ultima ricerca, mostrato come chip sopra i risultati. */
export interface FiltroAttivo {
  campo: string;
  etichetta: string;
  /** Valore leggibile; vuoto per le spunte (basta l'etichetta). */
  valore: string;
}

/** Filtro del modulo: chiave di traduzione dell'etichetta e se sta nella parte avanzata (a scomparsa). */
export interface DescrizioneFiltro<F> {
  campo: keyof F & string;
  etichetta: string;
  avanzato?: boolean;
}

/** Valore "non filtrato": vuoto, null o il valore di partenza ("Tutti", spunta tolta). */
function stessoValore(a: unknown, b: unknown): boolean {
  const vuoto = (v: unknown) => v === null || v === undefined || v === '';
  if (vuoto(a) && vuoto(b)) return true;
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  return a === b;
}

/** Campi data dei filtri: in $sessionStorage diventano stringhe e vanno riconvertiti. */
const CAMPI_DATA = ['daData', 'aData', 'daDataMissione', 'aDataMissione'];

/**
 * Comportamento comune degli elenchi di ordini e rimborsi:
 * - dipendente/UO su cui lavorare (app-utente-lavoro);
 * - ricerca con barra "Operazione in corso" e messaggio "nessun risultato";
 * - salvataggio dei filtri all'apertura di un documento e ripristino tornando con "Chiudi";
 * - filtri avanzati a scomparsa (aperti da soli se ce n'e' qualcuno valorizzato) e chip dei filtri usati
 *   nell'ultima ricerca, ciascuno rimovibile (la ricerca riparte senza quel filtro).
 */
@Directive()
export abstract class ElencoBase<T extends { id: number }, F extends object> {
  protected readonly ui = inject(UiService);
  protected readonly session = inject(SessioneAppService);
  protected readonly excelService = inject(ExcelExportService);
  protected readonly translateService = inject(TranslateService);
  private readonly statoElenco = inject(StatoElencoService);
  private readonly annunci = inject(AnnunciService);
  private readonly injector = inject(Injector);

  /** Valori dei filtri (il modello del form) e loro form (signal forms). */
  abstract readonly filtri: WritableSignal<F>;
  abstract readonly modulo: FieldTree<F>;
  /** Valori di partenza dei filtri, ripristinati da "Azzera". */
  protected abstract filtriIniziali(): F;
  protected abstract cerca(): Observable<T[]>;
  /**
   * Filtri da descrivere nei chip, nell'ordine in cui compaiono nel modulo.
   */
  protected abstract readonly descrizioneFiltri: DescrizioneFiltro<F>[];

  /** Dipendente selezionato (per l'utente normale e' lui stesso). */
  readonly account = signal<AccountUtente | null>(null);
  readonly scelta = signal<SceltaUtenteLavoro | null>(null);
  readonly special = signal<boolean | null>(null);
  readonly risultati = signal<T[] | null>(null);
  readonly nessunRisultato = signal(false);
  /** Ricerca in corso: al posto dei risultati compare lo scheletro della tabella. */
  readonly inRicerca = signal(false);
  readonly paginaIniziale = signal(1);
  /** Documento da cui si torna con "Chiudi": la sua riga si evidenzia per un attimo. */
  readonly rigaRecente = signal<number | null>(null);
  /** Posizione di scorrimento da ripristinare appena i risultati sono disegnati. */
  private scorrimentoDaRipristinare: number | null = null;
  /** Scelta di UO/dipendente da ripristinare (passata ad app-utente-lavoro). */
  readonly sceltaDaRipristinare: SceltaUtenteLavoro | null;

  /** La ricerca si puo' fare quando l'utente normale e' pronto o l'utente speciale ha scelto la UO. */
  readonly ricercaAbilitata = computed(() => this.special() === false || (this.special() === true && !!this.scelta()?.uo));

  /** Parte avanzata dei filtri aperta. */
  readonly filtriAvanzatiAperti = signal(false);
  /** Filtri dell'ultima ricerca: i chip descrivono i risultati mostrati, non quello che si sta scrivendo. */
  private readonly filtriRicerca = signal<F | null>(null);
  readonly filtriAttivi = computed<FiltroAttivo[]>(() => {
    const usati = this.filtriRicerca();
    return usati ? this.descriviFiltri(usati) : [];
  });
  /** Filtri avanzati valorizzati adesso (numero accanto a "Filtri avanzati", anche con la parte chiusa). */
  readonly avanzatiValorizzati = computed(() => {
    const v = this.filtri() as Record<string, unknown>;
    const iniziali = this.filtriIniziali() as Record<string, unknown>;
    return this.descrizioneFiltri.filter((d) => d.avanzato && !stessoValore(v[d.campo], iniziali[d.campo])).length;
  });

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
    this.inRicerca.set(true);
    this.session.setRootValue('salvataggio', true);
    this.filtriRicerca.set({ ...this.filtri() });
    this.prepara();
    this.cerca().subscribe({
      next: (list) => {
        this.session.setRootValue('salvataggio', false);
        this.inRicerca.set(false);
        this.risultati.set(list);
        this.nessunRisultato.set(list.length === 0);
        this.annunciaRisultati(list.length);
        this.riposiziona();
        // ExcelJS si scarica in anticipo, quando il browser e' libero: l'export parte subito
        if (list.length > 0 && this.conExcel) this.excelService.precarica();
      },
      error: (err) => {
        this.session.setRootValue('salvataggio', false);
        this.inRicerca.set(false);
        this.risultati.set(null);
        if (!isApplicationError(err)) this.ui.error('Errore durante la ricerca. Riprovare.');
      },
    });
  }

  /** Tornando dal documento: la pagina torna dov'era quando i risultati sono nella pagina. */
  private riposiziona(): void {
    const y = this.scorrimentoDaRipristinare;
    if (y === null) return;
    this.scorrimentoDaRipristinare = null;
    afterNextRender({ write: () => window.scrollTo({ top: y, behavior: 'instant' }) }, { injector: this.injector });
  }

  /** Esito della ricerca ai lettori di schermo: "12 risultati" o "Nessun risultato". */
  private annunciaRisultati(n: number): void {
    const t = (k: string) => this.translateService.instant(k) as string;
    this.annunci.annuncia(n === 0 ? t('elenchi.vuoto-titolo') : `${n} ${t(n === 1 ? 'elenchi.risultato' : 'elenchi.risultati')}`);
  }

  /** Prima di ogni ricerca (es. colonne che dipendono dai filtri usati). */
  protected prepara(): void {
    // niente da fare: gli elenchi che ne hanno bisogno lo ridefiniscono
  }

  onPagina(pagina: number): void {
    this.pagina = pagina;
  }

  apriChiudiFiltriAvanzati(): void {
    this.filtriAvanzatiAperti.update((aperti) => !aperti);
  }

  /**
   * Testo del valore di un filtro nel chip; null se il filtro, pur diverso dal valore di partenza, non restringe la
   * ricerca (es. uno stato "Tutti"). Gli elenchi con select lo ridefiniscono per mostrare la voce scelta.
   */
  protected testoFiltro(campo: keyof F & string, valore: unknown, _filtri: F): string | null {
    if (valore instanceof Date) return valore.toLocaleDateString('it-IT');
    if (typeof valore === 'boolean') return valore ? '' : null;
    return String(valore).trim() || null;
  }

  /** Filtri da azzerare togliendo quel chip (es. con una spunta anche i filtri che dipendono da lei). */
  protected azzeramentoFiltro(campo: keyof F & string): Partial<F> {
    return { [campo]: this.filtriIniziali()[campo] } as Partial<F>;
  }

  private descriviFiltri(filtri: F): FiltroAttivo[] {
    const v = filtri as Record<string, unknown>;
    const iniziali = this.filtriIniziali() as Record<string, unknown>;
    const attivi: FiltroAttivo[] = [];
    for (const d of this.descrizioneFiltri) {
      if (stessoValore(v[d.campo], iniziali[d.campo])) continue;
      const valore = this.testoFiltro(d.campo, v[d.campo], filtri);
      if (valore === null) continue;
      attivi.push({ campo: d.campo, etichetta: (this.translateService.instant(d.etichetta) as string).replace(/\s*\*\s*$/, ''), valore });
    }
    return attivi;
  }

  /** Toglie un filtro dai chip e rifa' la ricerca senza. */
  rimuoviFiltro(filtro: FiltroAttivo): void {
    this.filtri.update((v) => ({ ...v, ...this.azzeramentoFiltro(filtro.campo as keyof F & string) }));
    this.ricerca();
  }

  /** Dallo stato vuoto dell'elenco: toglie tutti i filtri e cerca di nuovo. */
  cercaSenzaFiltri(): void {
    this.azzera();
    this.ricerca();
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
      scorrimento: Math.round(window.scrollY),
      idAperto: row.id,
    } satisfies StatoElenco, this.rottaElenco(), percorso);
    location.hash = `#${percorso}`;
  }

  protected erroreExcel(err: unknown, cosa: string): void {
    console.error(err);
    this.ui.error(`Errore durante l'esportazione in Excel ${cosa}`);
  }

  private azzeraRisultati(): void {
    this.filtriRicerca.set(null);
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
    if (this.avanzatiValorizzati() > 0) this.filtriAvanzatiAperti.set(true);
    if (stato.ricercaEffettuata) {
      this.scorrimentoDaRipristinare = stato.scorrimento ?? null;
      this.rigaRecente.set(stato.idAperto ?? null);
      this.ricerca(stato.pagina || 1);
    }
  }
}
