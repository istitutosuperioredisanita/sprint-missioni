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
  templateUrl: './intestazione-documento.component.html',
  styleUrl: './intestazione-documento.component.scss',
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
