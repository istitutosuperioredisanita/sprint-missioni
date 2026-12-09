import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { IntestazioneDocumentoComponent } from '../../shared/stato-documento/intestazione-documento.component';
import { DocumentoFlusso } from './annullamenti.service';
import { formatoData } from './annullamento-base';

/**
 * Intestazione dell'annullamento salvato: la stessa di ordini e rimborsi (numero, data, stato e stato del flusso come
 * chip, percorso Inserito, Confermato, Alla firma, Approvato) e, se respinto, la motivazione del respingimento.
 */
@Component({
  selector: 'app-stato-annullamento',
  imports: [IntestazioneDocumentoComponent, MatIconModule, TranslatePipe],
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
      border-radius: 12px;
      background: var(--mat-sys-error-container, #ffdad6);
      color: var(--mat-sys-on-error-container, #410002);
    }
  `,
  template: `
    @if (doc(); as d) {
      <app-intestazione-documento [numero]="numero()" [data]="data()" [stato]="d.stato" [descrizioneStato]="d.decodeStato"
                                  [statoFlusso]="d.statoFlusso" [descrizioneFlusso]="d.decodeStatoFlusso" />
      @if (respinto()) {
        <div class="respinto" role="alert" data-testid="motivazione-flusso">
          <mat-icon aria-hidden="true">report</mat-icon>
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
