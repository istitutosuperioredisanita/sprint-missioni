import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { StatoChipComponent } from './stato-chip.component';
import { aspettoStatoDocumento, iconaFlusso, PASSI_DOCUMENTO, passoDocumento, respingimento, statoRespinto, tonoFlusso } from './stato-documento';

/**
 * Intestazione di ordini e rimborsi: numero e data di inserimento, stato e stato del flusso come chip
 * colorati e il percorso del documento (inserito, confermato, alla firma, approvato).
 * Altre voci (es. i dati SIGLA del rimborso) si aggiungono come contenuto con la classe "voce".
 */
@Component({
  selector: 'app-intestazione-documento',
  imports: [MatIconModule, StatoChipComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="intestazione">
      <div class="intestazione__riga">
        <div class="intestazione__dati">
          <span class="voce">
            <mat-icon aria-hidden="true">tag</mat-icon>
            <span class="voce__etichetta">{{ 'missione.form.numero' | translate }}:</span>
            <b>{{ numero() }}</b>
          </span>
          @if (data()) {
            <span class="voce">
              <mat-icon aria-hidden="true">event</mat-icon>
              <span class="voce__etichetta">{{ 'missione.form.data-inserimento' | translate }}:</span>
              <b>{{ data() }}</b>
            </span>
          }
          <ng-content />
        </div>
        <div class="intestazione__stati">
          <app-stato-chip data-testid="chip-stato" [testo]="statoRespinto() ? (statoRespinto()! | translate) : descrizioneStato()" [tono]="tono()" [icona]="icona()"
                          [etichetta]="'missione.form.stato' | translate" />
          @if (mostraFlusso()) {
            <app-stato-chip data-testid="chip-flusso" [tono]="tonoFlusso()" [icona]="iconaFlusso()"
                            [etichetta]="'missione.form.stato-flusso' | translate" [html]="!descrizioneFlusso()"
                            [testo]="descrizioneFlusso() || ('missione.form.stato-flusso.' + statoFlusso() | translate)" />
          }
        </div>
      </div>

      @if (passo() >= 0) {
        <ol class="percorso" [attr.aria-label]="'documento.avanzamento' | translate">
          @for (p of passi; track p; let i = $index) {
            <li class="percorso__passo" [class.percorso__passo--fatto]="i < passo()" [class.percorso__passo--corrente]="i === passo()"
                [class.percorso__passo--respinto]="i === passo() && respinto()" [attr.aria-current]="i === passo() ? 'step' : null">
              <span class="percorso__segno" aria-hidden="true">
                @if (i < passo() || (i === passo() && i === passi.length - 1)) {
                  <mat-icon>check</mat-icon>
                } @else if (i === passo() && respinto()) {
                  <mat-icon>priority_high</mat-icon>
                } @else {
                  {{ i + 1 }}
                }
              </span>
              <span class="percorso__testo" [innerHTML]="p | translate"></span>
            </li>
          }
        </ol>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 16px;
    }
    .intestazione {
      padding: 12px 16px;
      border-radius: 12px;
      border: 1px solid var(--mat-sys-outline-variant, #c4c6d0);
      background: var(--mat-sys-surface-container-low, #f3f4f9);
    }
    .intestazione__riga {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 16px;
    }
    .intestazione__dati {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 20px;
    }
    .intestazione__stati {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    :host ::ng-deep .voce {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--mat-sys-on-surface, #1a1c20);
    }
    :host ::ng-deep .voce mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: var(--mat-sys-primary, #40608b);
    }
    :host ::ng-deep .voce__etichetta {
      color: var(--mat-sys-on-surface-variant, #44474e);
    }

    /* percorso del documento */
    .percorso {
      display: flex;
      margin: 14px 0 2px;
      padding: 0;
      list-style: none;
      counter-reset: none;
    }
    .percorso__passo {
      position: relative;
      flex: 1 1 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      min-width: 0;
      text-align: center;
      font-size: 12px;
      line-height: 16px;
      color: var(--mat-sys-on-surface-variant, #44474e);
    }
    /* linea che unisce i passi */
    .percorso__passo + .percorso__passo::before {
      content: '';
      position: absolute;
      top: 12px;
      right: calc(50% + 16px);
      left: calc(-50% + 16px);
      height: 2px;
      border-radius: 1px;
      background: var(--mat-sys-outline-variant, #c4c6d0);
    }
    .percorso__passo--fatto + .percorso__passo::before {
      background: var(--mat-sys-primary, #40608b);
    }
    .percorso__segno {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      font-weight: 500;
      border: 2px solid var(--mat-sys-outline-variant, #c4c6d0);
      background: var(--mat-sys-surface, #fff);
      box-sizing: border-box;
    }
    .percorso__segno mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }
    .percorso__passo--fatto .percorso__segno {
      border-color: var(--mat-sys-primary, #40608b);
      background: var(--mat-sys-primary, #40608b);
      color: var(--mat-sys-on-primary, #fff);
    }
    .percorso__passo--corrente {
      color: var(--mat-sys-on-surface, #1a1c20);
      font-weight: 500;
    }
    .percorso__passo--corrente .percorso__segno {
      border-color: var(--mat-sys-primary, #40608b);
      background: var(--mat-sys-primary-container, #d4e3ff);
      color: var(--mat-sys-on-primary-container, #001c39);
    }
    .percorso__passo--respinto .percorso__segno {
      border-color: var(--mat-sys-error, #ba1a1a);
      background: var(--mat-sys-error-container, #ffdad6);
      color: var(--mat-sys-on-error-container, #410002);
    }
    .percorso__testo {
      max-width: 100%;
      overflow-wrap: anywhere;
    }
    @media (max-width: 599px) {
      .intestazione__dati {
        flex-direction: column;
        align-items: flex-start;
      }
    }
  `,
})
export class IntestazioneDocumentoComponent {
  readonly numero = input<string | number | null | undefined>('');
  readonly data = input<string | null | undefined>('');
  readonly stato = input<string | null | undefined>(null);
  readonly descrizioneStato = input<string | null | undefined>('');
  readonly statoFlusso = input<string | null | undefined>(null);
  /** Testo dello stato del flusso; se manca si usa la traduzione missione.form.stato-flusso.<codice>. */
  readonly descrizioneFlusso = input<string | null | undefined>(null);

  private readonly documento = computed(() => ({
    stato: this.stato(),
    statoFlusso: this.statoFlusso(),
    decodeStatoFlusso: this.descrizioneFlusso(),
  }));
  /** Documento respinto: un solo stato, quello del respingimento (es. "Respinto da Uo Spesa"). */
  protected readonly statoRespinto = computed(() => statoRespinto(this.documento()));

  protected readonly passi = PASSI_DOCUMENTO;
  protected readonly tono = computed(() => aspettoStatoDocumento(this.documento()).tono);
  protected readonly icona = computed(() => aspettoStatoDocumento(this.documento()).icona);
  protected readonly tonoFlusso = computed(() => tonoFlusso(this.statoFlusso()));
  protected readonly iconaFlusso = computed(() => iconaFlusso(this.statoFlusso()));
  protected readonly mostraFlusso = computed(() => !!this.statoFlusso() && this.statoFlusso() !== 'INS' && !this.statoRespinto());
  protected readonly passo = computed(() => passoDocumento(this.stato(), this.statoFlusso()));
  protected readonly respinto = computed(() => respingimento(this.documento()) !== null);
}
