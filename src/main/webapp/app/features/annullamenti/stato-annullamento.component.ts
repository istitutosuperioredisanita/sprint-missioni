import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { IntestazioneDocumentoComponent } from '../../shared/stato-documento/intestazione-documento.component';
import { DocumentoFlusso } from './annullamenti.service';
import { formatoData } from './annullamento-base';
import { CalloutComponent } from '../../shared/callout/callout.component';

/**
 * Intestazione dell'annullamento salvato: la stessa di ordini e rimborsi (numero, data, stato e stato del flusso come
 * chip, percorso Inserito, Confermato, Alla firma, Approvato) e, se respinto, la motivazione del respingimento.
 */
@Component({
  selector: 'app-stato-annullamento',
  host: { class: 'd-block' },
  imports: [CalloutComponent, IntestazioneDocumentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (doc(); as d) {
      <app-intestazione-documento [numero]="numero()" [data]="data()" [stato]="d.stato" [descrizioneStato]="d.decodeStato"
                                  [statoFlusso]="d.statoFlusso" [descrizioneFlusso]="d.decodeStatoFlusso" />
      @if (respinto()) {
        <app-callout tipo="danger" [titolo]="'global.respinto' | translate" role="alert" data-testid="motivazione-flusso">
          <span><b>{{ 'missione.form.motivazione-flusso' | translate }}:</b> {{ d.commentoFlusso }}</span>
        </app-callout>
      }
    }
  `,
})
export class StatoAnnullamentoComponent {
  readonly doc = input<DocumentoFlusso | null>(null);
  protected readonly numero = computed(() => {
    const d = this.doc();
    return d ? `${d.anno}/${d.numero}` : '';
  });
  protected readonly data = computed(() => formatoData(this.doc()?.dataInserimento));
  /** Respinto dalla UO o dalla segreteria, con il commento di chi l'ha respinto. */
  readonly respinto = computed(() => {
    const d = this.doc();
    return !!d?.commentoFlusso && d.stato === 'INS' && (d.statoFlusso === 'RUO' || d.statoFlusso === 'RUS');
  });
}
