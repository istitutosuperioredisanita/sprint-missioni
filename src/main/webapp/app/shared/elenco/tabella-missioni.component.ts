import { DataItPipe, leggiData } from '../../core/date/date-utils.service';
import { ApplicationRef, ChangeDetectionStrategy, Component, computed, DestroyRef, DOCUMENT, inject, input, OnInit, output, signal } from '@angular/core';
import { TooltipDirective } from '../tooltip/tooltip.directive';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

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

/** Chiave nella sessione del browser. */
const ROWS_PER_PAGE_KEY = 'rowsPerPage';


/**
 * Tabella dei risultati degli elenchi di missioni: tabella (.table) e paginazione (.pagination) di Bootstrap Italia,
 * con ordinamento per colonna, stampa della riga, stampa della pagina ed export Excel. Un clic sulla riga apre il
 * documento. Si disegnano solo le righe della pagina corrente.
 */
@Component({
  selector: 'app-tabella-missioni',
  imports: [IconaComponent, DataItPipe, StatoChipComponent, TooltipDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tabella">
      <div class="tabella__barra">
        <span class="tabella__conteggio" data-testid="conteggio">{{ righe().length }} <span>{{ (righe().length === 1 ? 'elenchi.risultato' : 'elenchi.risultati') | translate }}</span></span>
        <span class="tabella__spazio"></span>
        <button class="btn btn-outline-primary btn-xs" type="button" (click)="stampaPagina()">
          <app-icona nome="print" /> {{ 'global.button.print' | translate }}
        </button>
        @if (esportabile()) {
          <button class="btn btn-outline-primary btn-xs" type="button" data-testid="excel" (click)="excel.emit()">
            <app-icona nome="table_view" /> {{ 'global.button.export-excel' | translate }}
          </button>
        }
      </div>

      <div class="tabella__scroll">
        <table class="table tabella__tabella">
          <thead>
            <tr class="tabella__intestazione">
              @for (c of colonne(); track c.id) {
                <th scope="col" [class]="'al-' + (c.align ?? 'left') + ' col-' + c.id" [attr.aria-sort]="ariaSort(c.id)">
                  <button type="button" class="tabella__ordina" (click)="ordina(c.id)"
                          [attr.aria-label]="('global.paginator.ordina' | translate) + ' ' + (c.header | translate)">
                    <span>{{ c.header | translate }}</span>
                    <app-icona class="tabella__verso" [class.tabella__verso--attivo]="ordinamento().id === c.id"
                               [nome]="ordinamento().id === c.id && ordinamento().verso === 'desc' ? 'arrow_downward' : 'arrow_upward'" />
                  </button>
                  <span class="tabella__titolo-stampa" aria-hidden="true" [attr.data-titolo]="c.header | translate"></span>
                </th>
              }
              @if (stampabile()) {
                <th scope="col" class="al-center col-stampa">{{ 'global.button.print' | translate }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (r of righePagina(); track perRiga($index, r)) {
              <tr class="tabella__riga" tabindex="0" (click)="apri.emit(r)" (keydown.enter)="apri.emit(r)">
                @for (c of colonne(); track c.id) {
                  <td [class]="'tabella__cella al-' + (c.align ?? 'left') + ' col-' + c.id + ' tipo-' + (c.tipo ?? 'testo')" [attr.data-etichetta]="c.header | translate">
                    @switch (c.tipo) {
                      @case ('data') { {{ c.value(r) | dataIt: 'dd/MM/yyyy' }} }
                      @case ('dataOra') { {{ c.value(r) | dataIt: 'dd/MM/yyyy HH:mm' }} }
                      @case ('stato') {
                        @if (c.stato?.(r); as s) {
                          <app-stato-chip [testo]="comeTesto(c.value(r))" [tono]="s.tono" [icona]="s.icona" />
                        } @else { {{ c.value(r) }} }
                      }
                      @default { {{ c.value(r) }} }
                    }
                  </td>
                }
                @if (stampabile()) {
                  <td class="tabella__cella al-center col-stampa" [attr.data-etichetta]="'global.button.print' | translate">
                    <button class="btn btn-icona" type="button" (click)="$event.stopPropagation(); stampa.emit(r)"
                            [appTooltip]="'global.button.print' | translate" [attr.aria-label]="'global.button.print' | translate">
                      <app-icona nome="print" />
                    </button>
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>

      <div class="tabella__paginatore" data-testid="paginatore">
        <div class="tabella__per-pagina">
          <label [for]="idPerPagina">{{ 'global.form.items-per-page' | translate }}</label>
          <select class="form-select tabella__select" [id]="idPerPagina" [value]="perPagina()" #scelta (change)="cambiaPerPagina(+scelta.value)">
            @for (n of righePerPagina; track n) {
              <option [value]="n" [selected]="n === perPagina()">{{ n }}</option>
            }
          </select>
        </div>
        <span class="tabella__intervallo" data-testid="intervallo">{{ intervallo() }}</span>
        <nav class="pagination-wrapper tabella__navigazione" [attr.aria-label]="'global.paginator.navigazione' | translate">
          <ul class="pagination">
            <li class="page-item" [class.disabled]="indicePagina() === 0">
              <button type="button" class="page-link" [disabled]="indicePagina() === 0" (click)="vaiA(0)"
                      [attr.aria-label]="'global.paginator.prima' | translate"><app-icona nome="it-arrow-left-triangle" /></button>
            </li>
            <li class="page-item" [class.disabled]="indicePagina() === 0">
              <button type="button" class="page-link" [disabled]="indicePagina() === 0" (click)="vaiA(indicePagina() - 1)"
                      [attr.aria-label]="'global.paginator.precedente' | translate"><app-icona nome="chevron_left" /></button>
            </li>
            @for (n of numeriPagina(); track n) {
              <li class="page-item tabella__numero" [class.active]="n === indicePagina()">
                <button type="button" class="page-link" (click)="vaiA(n)" [attr.aria-current]="n === indicePagina() ? 'page' : null"
                        [attr.aria-label]="('global.paginator.pagina' | translate) + ' ' + (n + 1)">{{ n + 1 }}</button>
              </li>
            }
            <li class="page-item" [class.disabled]="indicePagina() >= ultimaPagina()">
              <button type="button" class="page-link" [disabled]="indicePagina() >= ultimaPagina()" (click)="vaiA(indicePagina() + 1)"
                      [attr.aria-label]="'global.paginator.successiva' | translate"><app-icona nome="chevron_right" /></button>
            </li>
            <li class="page-item" [class.disabled]="indicePagina() >= ultimaPagina()">
              <button type="button" class="page-link" [disabled]="indicePagina() >= ultimaPagina()" (click)="vaiA(ultimaPagina())"
                      [attr.aria-label]="'global.paginator.ultima' | translate"><app-icona nome="it-arrow-right-triangle" /></button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  `,
  styles: `
    .tabella__barra {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 0;
    }
    .tabella__conteggio {
      color: #5d7083;
      font-weight: 600;
    }
    .tabella__spazio {
      flex: 1;
    }
    .tabella__scroll {
      overflow-x: auto;
      border: 1px solid #d9dadb;
      border-radius: 4px;
    }
    .tabella__tabella {
      margin-bottom: 0;
      font-size: 1rem;
    }
    .tabella__intestazione th {
      position: sticky;
      top: 0;
      z-index: 1;
      white-space: nowrap;
    }
    .tabella__ordina {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      width: 100%;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      font-weight: 600;
      text-align: inherit;
      cursor: pointer;
    }
    .al-center .tabella__ordina {
      justify-content: center;
    }
    .al-right .tabella__ordina {
      justify-content: flex-end;
    }
    .tabella__ordina:hover span {
      text-decoration: underline;
    }
    .tabella__verso {
      width: 16px;
      height: 16px;
      opacity: 0;
      transition: opacity 0.15s;
    }
    .tabella__ordina:hover .tabella__verso,
    .tabella__ordina:focus-visible .tabella__verso {
      opacity: 0.5;
    }
    .tabella__verso--attivo,
    .tabella__ordina:hover .tabella__verso--attivo {
      opacity: 1;
      color: #0066cc;
    }
    .tabella__riga {
      cursor: pointer;
    }
    .tabella__riga:hover > td,
    .tabella__riga:focus-visible > td {
      --bs-table-bg: #f2f7fc;
    }
    .tabella__riga:focus-visible {
      outline: 2px solid #0066cc;
      outline-offset: -2px;
    }
    .tabella__cella {
      vertical-align: middle;
    }
    .al-left {
      text-align: left;
    }
    .al-center {
      text-align: center;
    }
    .al-right {
      text-align: right;
    }
    .tabella__paginatore {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 8px 24px;
      padding: 12px 0 0;
      font-size: 0.875rem;
      color: #1a1c20;
    }
    .tabella__per-pagina {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .tabella__per-pagina label {
      position: static;
      margin: 0;
      padding: 0;
      font-size: inherit;
      font-weight: 400;
      color: inherit;
      transform: none;
      white-space: nowrap;
    }
    .tabella__select {
      width: auto;
      min-width: 72px;
      height: 36px;
      padding: 0 32px 0 8px;
      font-size: inherit;
    }
    .tabella__intervallo {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .tabella__navigazione .pagination {
      margin: 0;
      flex-wrap: wrap;
    }
    .tabella__navigazione .page-link {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 36px;
      height: 36px;
      padding: 0 8px;
      font-size: inherit;
      cursor: pointer;
    }
    .tabella__navigazione app-icona {
      width: 18px;
      height: 18px;
    }
    /* Telefono: ogni riga diventa una scheda con "etichetta: valore"; la barra va a capo. */
    @media (max-width: 599px) {
      .tabella__barra {
        flex-wrap: wrap;
      }
      .tabella__conteggio {
        flex-basis: 100%;
      }
      .tabella__spazio {
        display: none;
      }
      .tabella__barra button {
        white-space: nowrap;
      }
      .tabella__scroll {
        border: 0;
        overflow-x: visible;
      }
      .tabella__tabella,
      .tabella__tabella tbody {
        display: block;
        background: transparent;
      }
      .tabella__tabella thead {
        display: none;
      }
      .tabella__tabella tr.tabella__riga {
        display: block;
        height: auto;
        margin-bottom: 12px;
        padding: 8px 0;
        border: 1px solid #d9dadb;
        border-radius: 4px;
        background: #fff;
      }
      .tabella__tabella td.tabella__cella {
        display: grid;
        grid-template-columns: minmax(96px, 40%) 1fr;
        gap: 12px;
        align-items: center;
        min-height: 32px;
        padding: 2px 16px;
        border: 0;
        box-shadow: none;
        text-align: left;
      }
      .tabella__tabella td.tabella__cella::before {
        content: attr(data-etichetta);
        color: #5d7083;
        font-weight: 600;
      }
      .tabella__tabella td.tabella__cella:empty,
      .tabella__tabella td.tabella__cella.col-stampa {
        justify-items: start;
      }
      .tabella__paginatore {
        justify-content: center;
      }
      .tabella__numero:not(.active) {
        display: none;
      }
    }
    @media print {
      .tabella__barra,
      .tabella__paginatore,
      .col-stampa {
        display: none;
      }
      /* in stampa la tabella intera: niente scorrimento, testo piu' piccolo che va a capo */
      .tabella__scroll {
        overflow: visible;
        border: 0;
      }
      .tabella__tabella {
        width: 100%;
        font-size: 8.5pt;
      }
      .tabella__tabella thead {
        display: table-header-group;
      }
      /* intestazioni, numeri, date e stato su una riga; i testi vanno a capo solo fra le parole */
      .tabella__intestazione th {
        position: static;
        white-space: nowrap;
      }
      .tabella__tabella th,
      .tabella__tabella td {
        padding: 3px 4px;
        word-break: normal;
        overflow-wrap: break-word;
        hyphens: none;
      }
      .tabella__cella:not(.tipo-testo) {
        white-space: nowrap;
      }
      .tabella__riga {
        break-inside: avoid;
      }
      .tabella__verso {
        display: none;
      }
      /* Chrome non ripete i pulsanti nell'intestazione sui fogli successivi: in stampa il titolo e' testo */
      .tabella__ordina {
        display: none;
      }
      .tabella__intestazione .tabella__titolo-stampa {
        display: inline;
      }
      /* testo generato: non si somma al nome della colonna nel testo della pagina */
      .tabella__titolo-stampa::after {
        content: attr(data-titolo);
      }
    }
    .tabella__titolo-stampa {
      display: none;
    }
  `,
})
export class TabellaMissioniComponent<T> implements OnInit {
  private readonly session = inject(SessioneAppService);
  private static prossimoId = 0;

  readonly righe = input.required<T[]>();
  readonly colonne = input.required<ColonnaMissione<T>[]>();
  readonly stampabile = input(true);
  /** Mostra il pulsante "Esporta Excel" (l'elenco gestisce l'evento excel). */
  readonly esportabile = input(true);
  /** Pagina (da 1) da mostrare all'apertura, per il ripristino dei filtri. */
  readonly paginaIniziale = input(1);

  readonly apri = output<T>();
  readonly stampa = output<T>();
  readonly excel = output<void>();
  readonly pagina = output<number>();

  protected readonly righePerPagina = RIGHE_PER_PAGINA;
  protected readonly idPerPagina = `tabella-per-pagina-${TabellaMissioniComponent.prossimoId++}`;

  protected readonly perPagina = signal(Number(this.session.storageGet<number | string>(ROWS_PER_PAGE_KEY)) || 10);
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
    if (o.id !== id) this.ordinamento.set({ id, verso: 'asc' });
    else if (o.verso === 'asc') this.ordinamento.set({ id, verso: 'desc' });
    else this.ordinamento.set({ id: null, verso: 'asc' });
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
    this.session.storageSet(ROWS_PER_PAGE_KEY, n);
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
