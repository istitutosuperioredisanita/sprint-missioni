import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { StatoChipComponent } from './stato-chip.component';
import { aspettoStatoDocumento, iconaFlusso, PASSI_DOCUMENTO, passoDocumento, respingimento, STATI_ANNULLATO, statoRespinto, tonoFlusso } from './stato-documento';
import { IconaComponent } from '../icona/icona.component';

/**
 * Intestazione di ordini e rimborsi: numero e data di inserimento, stato e stato del flusso come chip
 * colorati e il percorso del documento (inserito, confermato, alla firma, approvato).
 * Altre voci (es. i dati SIGLA del rimborso) si aggiungono come contenuto con la classe "voce".
 */
@Component({
  selector: 'app-intestazione-documento',
  imports: [IconaComponent, StatoChipComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="intestazione">
      <div class="intestazione__riga">
        <div class="intestazione__dati">
          <span class="voce">
            <app-icona nome="tag" />
            <span class="voce__etichetta">{{ 'missione.form.numero' | translate }}:</span>
            <b>{{ numero() }}</b>
          </span>
          @if (data()) {
            <span class="voce">
              <app-icona nome="event" />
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
                            [etichetta]="'missione.form.stato-flusso' | translate"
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
                  <app-icona nome="check" />
                } @else if (i === passo() && respinto()) {
                  <app-icona nome="priority_high" />
                } @else {
                  {{ i + 1 }}
                }
              </span>
              <span class="percorso__testo">{{ p | translate }}</span>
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
      border-radius: 4px;
      border: 1px solid var(--tema-outline-variant, #d9dadb);
      background: var(--tema-surface-container-low, #f3f7fc);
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
      color: var(--tema-on-surface, #1a1c20);
    }
    :host ::ng-deep .voce app-icona {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: var(--tema-primary, #0066cc);
    }
    :host ::ng-deep .voce__etichetta {
      color: var(--tema-on-surface-variant, #5d7083);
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
      color: var(--tema-on-surface-variant, #5d7083);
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
      background: var(--tema-outline-variant, #d9dadb);
    }
    .percorso__passo--fatto + .percorso__passo::before {
      background: var(--tema-primary, #0066cc);
    }
    .percorso__segno {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      font-weight: 500;
      border: 2px solid var(--tema-outline-variant, #d9dadb);
      background: var(--tema-surface, #fff);
      box-sizing: border-box;
    }
    .percorso__segno app-icona {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }
    .percorso__passo--fatto .percorso__segno {
      border-color: var(--tema-primary, #0066cc);
      background: var(--tema-primary, #0066cc);
      color: var(--tema-on-primary, #fff);
    }
    .percorso__passo--corrente {
      color: var(--tema-on-surface, #1a1c20);
      font-weight: 500;
    }
    .percorso__passo--corrente .percorso__segno {
      border-color: var(--tema-primary, #0066cc);
      background: var(--tema-primary-container, #e6f2ff);
      color: var(--tema-on-primary-container, #004d99);
    }
    .percorso__passo--respinto .percorso__segno {
      border-color: var(--tema-error, #cc334d);
      background: var(--tema-error-container, #fbe9ec);
      color: var(--tema-on-error-container, #8a1f31);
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
  /**
   * Chip del flusso: non per i documenti non inviati o respinti (un solo stato) ne' per quelli annullati, dove il
   * flusso ripeterebbe l'annullamento gia' mostrato dallo stato del documento.
   */
  protected readonly mostraFlusso = computed(() => {
    const flusso = this.statoFlusso();
    if (!flusso || flusso === 'INS' || this.statoRespinto()) return false;
    return !(STATI_ANNULLATO.includes(flusso) && STATI_ANNULLATO.includes(this.stato() ?? ''));
  });
  protected readonly passo = computed(() => passoDocumento(this.stato(), this.statoFlusso()));
  protected readonly respinto = computed(() => respingimento(this.documento()) !== null);
}
