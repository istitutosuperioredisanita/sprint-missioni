import { DataItPipe, leggiData } from '../../core/date/date-utils.service';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injectable,
  input,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatPaginator, MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { StatoChipComponent } from '../stato-documento/stato-chip.component';
import { TonoStato } from '../stato-documento/stato-documento';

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

/** Etichette del paginatore nella lingua scelta (italiano o inglese), aggiornate al cambio di lingua. */
@Injectable()
export class PaginatorIntlIt extends MatPaginatorIntl implements OnDestroy {
  private readonly translate = inject(TranslateService);
  private readonly sub = this.translate.onLangChange.subscribe(() => this.aggiorna());

  constructor() {
    super();
    this.aggiorna();
  }

  override getRangeLabel = (page: number, pageSize: number, length: number): string => {
    const di = this.testo('global.paginator.di', 'di');
    if (length === 0) return `0 ${di} 0`;
    const start = page * pageSize;
    return `${start + 1} – ${Math.min(start + pageSize, length)} ${di} ${length}`;
  };

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  private aggiorna(): void {
    this.itemsPerPageLabel = this.testo('global.form.items-per-page', 'Elementi per pagina:');
    this.nextPageLabel = this.testo('global.paginator.successiva', 'Pagina successiva');
    this.previousPageLabel = this.testo('global.paginator.precedente', 'Pagina precedente');
    this.firstPageLabel = this.testo('global.paginator.prima', 'Prima pagina');
    this.lastPageLabel = this.testo('global.paginator.ultima', 'Ultima pagina');
    this.changes.next();
  }

  /** Testo tradotto; finche' i file di lingua non sono caricati resta l'italiano. */
  private testo(chiave: string, italiano: string): string {
    const t = this.translate.instant(chiave) as string;
    return t && t !== chiave ? t : italiano;
  }
}
/** Chiave nella sessione del browser. */
const ROWS_PER_PAGE_KEY = 'rowsPerPage';

/**
 * Tabella dei risultati degli elenchi di missioni: ordinamento per colonna, paginazione,
 * stampa della riga, stampa della pagina ed export Excel. Un clic sulla riga apre il documento.
 */
@Component({
  selector: 'app-tabella-missioni',
  imports: [MatIconModule, DataItPipe, MatButtonModule, StatoChipComponent, MatPaginatorModule, MatSortModule, MatTableModule, MatTooltipModule, TranslatePipe],
  providers: [{ provide: MatPaginatorIntl, useClass: PaginatorIntlIt }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tabella">
      <div class="tabella__barra">
        <span class="tabella__conteggio" data-testid="conteggio">{{ righe().length }} <span>{{ (righe().length === 1 ? 'elenchi.risultato' : 'elenchi.risultati') | translate }}</span></span>
        <span class="tabella__spazio"></span>
        <button mat-stroked-button type="button" (click)="stampaPagina()">
          <mat-icon>print</mat-icon> {{ 'global.button.print' | translate }}
        </button>
        @if (esportabile()) {
          <button mat-stroked-button type="button" data-testid="excel" (click)="excel.emit()">
            <mat-icon>table_view</mat-icon> {{ 'global.button.export-excel' | translate }}
          </button>
        }
      </div>

      <div class="tabella__scroll">
        <table mat-table matSort [dataSource]="dataSource" [trackBy]="perRiga" class="tabella__tabella">
          @for (c of colonne(); track c.id) {
            <ng-container [matColumnDef]="c.id">
              <th mat-header-cell *matHeaderCellDef mat-sort-header [class]="'al-' + (c.align ?? 'left')"><span>{{ c.header | translate }}</span></th>
              <td mat-cell *matCellDef="let r" [class]="'al-' + (c.align ?? 'left')" [attr.data-etichetta]="c.header | translate">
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
            </ng-container>
          }
          @if (stampabile()) {
            <ng-container matColumnDef="stampa">
              <th mat-header-cell *matHeaderCellDef class="al-center">{{ 'global.button.print' | translate }}</th>
              <td mat-cell *matCellDef="let r" class="al-center" [attr.data-etichetta]="'global.button.print' | translate">
                <button mat-icon-button type="button" (click)="$event.stopPropagation(); stampa.emit(r)"
                        [matTooltip]="'global.button.print' | translate" [attr.aria-label]="'global.button.print' | translate">
                  <mat-icon>print</mat-icon>
                </button>
              </td>
            </ng-container>
          }
          <tr mat-header-row *matHeaderRowDef="idColonne(); sticky: true"></tr>
          <tr mat-row *matRowDef="let row; columns: idColonne()" class="tabella__riga" tabindex="0"
              (click)="apri.emit(row)" (keydown.enter)="apri.emit(row)"></tr>
        </table>
      </div>

      <mat-paginator [pageSizeOptions]="[5, 10, 20, 50]" [pageSize]="pageSize" showFirstLastButtons (page)="onPage($event)" />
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
      color: var(--mat-sys-on-surface-variant, #44474e);
      font-weight: 500;
    }
    .tabella__spazio {
      flex: 1;
    }
    .tabella__scroll {
      overflow-x: auto;
      border: 1px solid var(--mat-sys-outline-variant, #c4c6d0);
      border-radius: 12px;
    }
    .tabella__tabella {
      width: 100%;
    }
    .tabella__riga {
      cursor: pointer;
    }
    .tabella__riga:hover,
    .tabella__riga:focus-visible {
      background: color-mix(in srgb, #40608b 8%, transparent);
      outline: none;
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
    th.al-center ::ng-deep .mat-sort-header-container {
      justify-content: center;
    }
    th.al-right ::ng-deep .mat-sort-header-container {
      justify-content: flex-end;
    }
    mat-paginator {
      background: transparent;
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
      /* thead e tbody li crea mat-table: si raggiungono solo con ::ng-deep */
      .tabella__tabella,
      .tabella__tabella ::ng-deep tbody {
        display: block;
        background: transparent;
      }
      .tabella__tabella ::ng-deep thead {
        display: none;
      }
      .tabella__tabella tr.mat-mdc-row {
        display: block;
        height: auto;
        margin-bottom: 12px;
        padding: 8px 0;
        border: 1px solid var(--mat-sys-outline-variant, #c4c6d0);
        border-radius: 12px;
        background: var(--mat-sys-surface-container-lowest, #fff);
      }
      .tabella__tabella td.mat-mdc-cell {
        display: grid;
        grid-template-columns: minmax(96px, 40%) 1fr;
        gap: 12px;
        align-items: center;
        min-height: 32px;
        padding: 2px 16px;
        border: 0;
        text-align: left;
      }
      .tabella__tabella td.mat-mdc-cell::before {
        content: attr(data-etichetta);
        color: var(--mat-sys-on-surface-variant, #44474e);
        font-weight: 500;
      }
      .tabella__tabella td.mat-mdc-cell:empty,
      .tabella__tabella td.mat-mdc-cell.mat-column-stampa {
        justify-items: start;
      }
    }
    @media print {
      .tabella__barra,
      mat-paginator,
      .mat-column-stampa {
        display: none;
      }
    }
  `,
})
export class TabellaMissioniComponent<T> implements AfterViewInit {
  /** Valore di colonna come testo (vuoto se manca), per i chip di stato. */
  protected comeTesto(valore: unknown): string {
    return valore === null || valore === undefined ? '' : String(valore);
  }

  private readonly session = inject(SessioneAppService);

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

  readonly idColonne = computed(() => [...this.colonne().map((c) => c.id), ...(this.stampabile() ? ['stampa'] : [])]);
  readonly dataSource = new MatTableDataSource<T>([]);
  pageSize = Number(this.session.storageGet<number | string>(ROWS_PER_PAGE_KEY)) || 10;

  private readonly paginator = viewChild.required(MatPaginator);
  private readonly sort = viewChild.required(MatSort);
  /** Paginatore e ordinamento collegati: prima la tabella disegnerebbe tutte le righe, non solo la pagina. */
  private readonly pronta = signal(false);

  /** Le righe restano le stesse (stesso documento) quando si cambia pagina o ordinamento: si riusano. */
  readonly perRiga = (_indice: number, riga: T): unknown => (riga as { id?: unknown })?.id ?? riga;

  constructor() {
    effect(() => {
      const righe = this.righe();
      if (this.pronta()) this.dataSource.data = righe;
    });
    this.dataSource.sortingDataAccessor = (row, id) => {
      const col = this.colonne().find((c) => c.id === id);
      const v = col?.value(row);
      if (v == null) return '';
      if (col?.tipo === 'data' || col?.tipo === 'dataOra') return leggiData(v)?.getTime() ?? 0;
      return typeof v === 'number' ? v : String(v).toLowerCase();
    };
  }

  ngAfterViewInit(): void {
    this.dataSource.paginator = this.paginator();
    this.dataSource.sort = this.sort();
    this.dataSource.data = this.righe();
    this.pronta.set(true);
    const start = this.paginaIniziale() - 1;
    if (start > 0) {
      // dopo che il paginatore conosce il numero di righe
      queueMicrotask(() => {
        const p = this.paginator();
        if (start < p.getNumberOfPages()) {
          p.pageIndex = start;
          this.dataSource.paginator = p;
        }
      });
    }
  }

  onPage(e: PageEvent): void {
    if (e.pageSize !== this.pageSize) {
      this.pageSize = e.pageSize;
      this.session.storageSet(ROWS_PER_PAGE_KEY, e.pageSize);
    }
    this.pagina.emit(e.pageIndex + 1);
  }

  stampaPagina(): void {
    window.print();
  }
}
