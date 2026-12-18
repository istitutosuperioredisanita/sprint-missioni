import { DataItPipe, leggiData } from '../../core/date/date-utils.service';
import { ApplicationRef, ChangeDetectionStrategy, Component, computed, DestroyRef, DOCUMENT, inject, input, OnInit, output, signal } from '@angular/core';
import { TooltipDirective } from '../tooltip/tooltip.directive';
import { Dialog } from '@angular/cdk/dialog';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Overlay } from '@angular/cdk/overlay';
import { AnteprimaDocumentoComponent, AzioneAnteprima, DatiAnteprima, DocumentoAnteprima } from './anteprima-documento.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { PreferenzeService } from '../../core/preferenze/preferenze.service';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { StatoChipComponent } from '../stato-documento/stato-chip.component';
import { TonoStato } from '../stato-documento/stato-documento';
import { IconaComponent } from '../icona/icona.component';

/** Colonna della tabella dei risultati. */
export interface ColonnaMissione<T> {
  id: string;
  /** Chiave di traduzione dell'intestazione. */
  header: string;
  value: (row: T) => unknown;
  tipo?: 'testo' | 'numero' | 'data' | 'dataOra' | 'stato';
  align?: 'left' | 'center' | 'right';
  /** Per le colonne di tipo 'stato': colore e icona del chip, dalla riga (il testo e' value). */
  stato?: (row: T) => { tono: TonoStato; icona: string };
}

/** Ordinamento della tabella: colonna e verso; senza colonna l'ordine e' quello del server. */
interface Ordinamento {
  id: string | null;
  verso: 'asc' | 'desc';
}

/** Righe per pagina proposte nella scelta sotto la tabella. */
const RIGHE_PER_PAGINA = [5, 10, 20, 50];
/** Numeri di pagina mostrati insieme nella paginazione. */
const PAGINE_VISIBILI = 5;

/** Righe per pagina scelte dall'utente: preferenza salvata nel browser (prima stava solo nella sessione). */
const PREFERENZA_RIGHE = 'righePerPagina';
const ROWS_PER_PAGE_KEY = 'rowsPerPage';


/**
 * Tabella dei risultati degli elenchi di missioni: tabella (.table) e paginazione (.pagination) di Bootstrap Italia,
 * con ordinamento per colonna, stampa della riga, stampa della pagina ed export Excel. Un clic sulla riga apre il
 * documento. Si disegnano solo le righe della pagina corrente.
 */
@Component({
  selector: 'app-tabella-missioni',
  imports: [IconaComponent, DataItPipe, StatoChipComponent, TooltipDirective, TranslatePipe, CdkMenuTrigger, CdkMenu, CdkMenuItem],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tabella-missioni.component.html',
  styleUrl: './tabella-missioni.component.scss',
})
export class TabellaMissioniComponent<T> implements OnInit {
  private readonly session = inject(SessioneAppService);
  private static prossimoId = 0;

  readonly righe = input.required<T[]>();
  readonly colonne = input.required<ColonnaMissione<T>[]>();
  readonly stampabile = input(true);
  /** Mostra il pulsante "Esporta Excel" (l'elenco gestisce l'evento excel). */
  readonly esportabile = input(true);
  /** Tipo del documento per l'anteprima (es. "Ordine di missione"); senza, niente anteprima. */
  readonly tipoDocumento = input<string | null>(null);
  /** URL dell'elenco degli allegati del documento, mostrati nell'anteprima. */
  readonly urlAllegati = input<string | null>(null);
  /** id della riga da cui si torna con "Chiudi" (evidenziata). */
  readonly rigaRecente = input<number | null>(null);
  /** Pagina (da 1) da mostrare all'apertura, per il ripristino dei filtri. */
  readonly paginaIniziale = input(1);

  readonly apri = output<T>();
  readonly stampa = output<T>();
  readonly excel = output<void>();
  readonly pagina = output<number>();

  protected readonly righePerPagina = RIGHE_PER_PAGINA;
  protected readonly idPerPagina = `tabella-per-pagina-${TabellaMissioniComponent.prossimoId++}`;

  private readonly preferenze = inject(PreferenzeService);
  /** Nome della tabella per ricordare l'ordinamento scelto (es. "elenco-ordini"); senza, l'ordinamento non si ricorda. */
  readonly nomePreferenze = input<string | null>(null);

  protected readonly perPagina = signal(
    Number(this.preferenze.leggi<number>(PREFERENZA_RIGHE) ?? this.session.storageGet<number | string>(ROWS_PER_PAGE_KEY)) || 10,
  );
  protected readonly ordinamento = signal<Ordinamento>({ id: null, verso: 'asc' });
  /** Indice (da 0) della pagina scelta; quella mostrata non supera l'ultima (vedi indicePagina()). */
  private readonly paginaScelta = signal(0);

  protected readonly ultimaPagina = computed(() => Math.max(0, Math.ceil(this.righe().length / this.perPagina()) - 1));
  protected readonly indicePagina = computed(() => Math.min(this.paginaScelta(), this.ultimaPagina()));

  private readonly righeOrdinate = computed(() => {
    const { id, verso } = this.ordinamento();
    const righe = this.righe();
    const col = id ? this.colonne().find((c) => c.id === id) : undefined;
    if (!col) return righe;
    const chiave = (r: T) => this.chiaveOrdinamento(col, r);
    const segno = verso === 'asc' ? 1 : -1;
    return [...righe].sort((a, b) => {
      const x = chiave(a);
      const y = chiave(b);
      return (x < y ? -1 : x > y ? 1 : 0) * segno;
    });
  });

  /** Vero mentre il browser stampa: si stampano tutte le righe, non solo la pagina corrente. */
  private readonly inStampa = signal(false);

  protected readonly righePagina = computed(() => {
    if (this.inStampa()) return this.righeOrdinate();
    const inizio = this.indicePagina() * this.perPagina();
    return this.righeOrdinate().slice(inizio, inizio + this.perPagina());
  });

  /** Numeri delle pagine attorno alla corrente (da 0). */
  protected readonly numeriPagina = computed(() => {
    const ultima = this.ultimaPagina();
    const quante = Math.min(PAGINE_VISIBILI, ultima + 1);
    const inizio = Math.max(0, Math.min(this.indicePagina() - Math.floor(PAGINE_VISIBILI / 2), ultima + 1 - quante));
    return Array.from({ length: quante }, (_, i) => inizio + i);
  });

  /** "1 – 10 di 25", come il paginatore di prima. */
  protected readonly intervallo = computed(() => {
    this.lingua();
    const di = this.testo('global.paginator.di', 'di');
    const totale = this.righe().length;
    if (totale === 0) return `0 ${di} 0`;
    const inizio = this.indicePagina() * this.perPagina();
    return `${inizio + 1} – ${Math.min(inizio + this.perPagina(), totale)} ${di} ${totale}`;
  });

  /** Le righe restano le stesse (stesso documento) quando si cambia pagina o ordinamento: si riusano. */
  readonly perRiga = (_indice: number, riga: T): unknown => (riga as { id?: unknown })?.id ?? riga;

  private readonly translate = inject(TranslateService);
  /** Lingua caricata: cambia dopo il caricamento delle traduzioni (onLangChange), per ricalcolare intervallo(). */
  private readonly lingua = signal(this.translate.getCurrentLang());

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe((e) => this.lingua.set(e.lang));
    // Stampa (pulsante o Ctrl+P): prima della stampa si mostrano tutte le righe e si ridisegna subito,
    // perche' il browser fotografa la pagina appena finito l'evento beforeprint.
    const finestra = inject(DOCUMENT).defaultView;
    const app = inject(ApplicationRef);
    if (finestra) {
      const prima = () => {
        this.inStampa.set(true);
        app.tick();
      };
      const dopo = () => this.inStampa.set(false);
      finestra.addEventListener('beforeprint', prima);
      finestra.addEventListener('afterprint', dopo);
      inject(DestroyRef).onDestroy(() => {
        finestra.removeEventListener('beforeprint', prima);
        finestra.removeEventListener('afterprint', dopo);
      });
    }
  }

  /** Pagina iniziale (ripristino dei filtri): mostrata appena le righe la contengono (vedi indicePagina()). */
  ngOnInit(): void {
    this.paginaScelta.set(Math.max(0, this.paginaIniziale() - 1));
    // ordinamento scelto l'ultima volta per questa tabella, se la colonna c'e' ancora
    const salvato = this.chiaveOrdinamentoSalvato() ? this.preferenze.leggi<Ordinamento>(this.chiaveOrdinamentoSalvato()!) : undefined;
    if (salvato?.id && (salvato.verso === 'asc' || salvato.verso === 'desc') && this.colonne().some((c) => c.id === salvato.id)) {
      this.ordinamento.set({ id: salvato.id, verso: salvato.verso });
    }
  }

  /** Colonna "Azioni": anteprima, apri, stampa. */
  protected readonly conAzioni = computed(() => this.stampabile() || !!this.tipoDocumento());

  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);

  /** Anteprima del documento nel pannello laterale; "Apri" e "Stampa" passano dall'elenco come il clic sulla riga. */
  anteprima(riga: T): void {
    const tipo = this.tipoDocumento();
    if (!tipo) return;
    const dati: DatiAnteprima = {
      tipo,
      documento: riga as unknown as DocumentoAnteprima,
      voci: this.colonne()
        .filter((c) => !['anno', 'numero', 'dataInserimento', 'stato'].includes(c.id))
        .map((c) => ({ etichetta: c.header, valore: c.value(riga), tipo: c.tipo })),
      urlAllegati: this.urlAllegati(),
      stampabile: this.stampabile(),
    };
    const ref = this.dialog.open<AzioneAnteprima, DatiAnteprima>(AnteprimaDocumentoComponent, {
      data: dati,
      panelClass: 'pannello-laterale',
      width: 'min(480px, 100vw)',
      height: '100%',
      positionStrategy: this.overlay.position().global().right('0').top('0'),
      role: 'dialog',
      ariaModal: true,
      ariaLabelledBy: 'anteprima-titolo',
      autoFocus: 'dialog',
    });
    ref.closed.subscribe((azione) => {
      if (azione === 'apri') this.apri.emit(riga);
      else if (azione === 'stampa') this.stampa.emit(riga);
    });
  }

  protected numeroRiga(riga: T): string {
    const r = riga as { anno?: unknown; numero?: unknown };
    return [r.anno, r.numero].filter((x) => x != null).join('/');
  }

  protected idRiga(riga: T): unknown {
    return (riga as { id?: unknown })?.id;
  }

  /** Valore di colonna come testo (vuoto se manca), per i chip di stato. */
  protected comeTesto(valore: unknown): string {
    return valore === null || valore === undefined ? '' : String(valore);
  }

  protected ariaSort(id: string): 'ascending' | 'descending' | null {
    const o = this.ordinamento();
    return o.id === id ? (o.verso === 'asc' ? 'ascending' : 'descending') : null;
  }

  /** Come prima: crescente, decrescente, poi l'ordine del server. La pagina corrente resta. */
  protected ordina(id: string): void {
    const o = this.ordinamento();
    if (o.id !== id) this.impostaOrdinamento({ id, verso: 'asc' });
    else if (o.verso === 'asc') this.impostaOrdinamento({ id, verso: 'desc' });
    else this.impostaOrdinamento({ id: null, verso: 'asc' });
  }

  private impostaOrdinamento(o: Ordinamento): void {
    this.ordinamento.set(o);
    const chiave = this.chiaveOrdinamentoSalvato();
    if (chiave) this.preferenze.salva(chiave, o.id ? o : null);
  }

  private chiaveOrdinamentoSalvato(): string | null {
    const nome = this.nomePreferenze();
    return nome ? `ordinamento.${nome}` : null;
  }

  protected vaiA(indice: number): void {
    const nuova = Math.max(0, Math.min(indice, this.ultimaPagina()));
    if (nuova === this.indicePagina()) return;
    this.paginaScelta.set(nuova);
    this.pagina.emit(nuova + 1);
  }

  protected cambiaPerPagina(n: number): void {
    if (!n || n === this.perPagina()) return;
    // resta visibile la prima riga della pagina corrente
    const primaRiga = this.indicePagina() * this.perPagina();
    this.perPagina.set(n);
    this.preferenze.salva(PREFERENZA_RIGHE, n);
    this.paginaScelta.set(Math.floor(primaRiga / n));
    this.pagina.emit(this.indicePagina() + 1);
  }

  stampaPagina(): void {
    window.print();
  }

  private chiaveOrdinamento(col: ColonnaMissione<T>, riga: T): string | number {
    const v = col.value(riga);
    if (v == null) return '';
    if (col.tipo === 'data' || col.tipo === 'dataOra') return leggiData(v)?.getTime() ?? 0;
    return typeof v === 'number' ? v : String(v).toLowerCase();
  }

  /** Testo tradotto; finche' i file di lingua non sono caricati resta l'italiano. */
  private testo(chiave: string, italiano: string): string {
    const t = this.translate.instant(chiave) as string;
    return t && t !== chiave ? t : italiano;
  }
}
