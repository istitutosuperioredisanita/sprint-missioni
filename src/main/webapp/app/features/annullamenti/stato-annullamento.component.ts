import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { IntestazioneDocumentoComponent } from '../../shared/stato-documento/intestazione-documento.component';
import { DocumentoFlusso } from './annullamenti.service';
import { formatoData } from './annullamento-base';
import { IconaComponent } from '../../shared/icona/icona.component';

/**
 * Intestazione dell'annullamento salvato: la stessa di ordini e rimborsi (numero, data, stato e stato del flusso come
 * chip, percorso Inserito, Confermato, Alla firma, Approvato) e, se respinto, la motivazione del respingimento.
 */
@Component({
  selector: 'app-stato-annullamento',
  imports: [IconaComponent, IntestazioneDocumentoComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .respinto {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 10px 14px;
      margin: -4px 0 16px;
      border-radius: 4px;
      background: var(--mat-sys-error-container, #fbe9ec);
      color: var(--mat-sys-on-error-container, #8a1f31);
    }
  `,
  template: `
    @if (doc(); as d) {
      <app-intestazione-documento [numero]="numero()" [data]="data()" [stato]="d.stato" [descrizioneStato]="d.decodeStato"
                                  [statoFlusso]="d.statoFlusso" [descrizioneFlusso]="d.decodeStatoFlusso" />
      @if (respinto()) {
        <div class="respinto" role="alert" data-testid="motivazione-flusso">
          <app-icona nome="report" />
          <span><b>{{ 'missione.form.motivazione-flusso' | translate }}:</b> {{ d.commentoFlusso }}</span>
        </div>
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
