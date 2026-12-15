import { DataItPipe } from '../../../core/date/date-utils.service';
import { ChangeDetectionStrategy, Component, inject, input, signal, TemplateRef, viewChild } from '@angular/core';
import { Dialog } from '@angular/cdk/dialog';

import { FinestraComponent } from '../../../core/ui/finestra.component';
import { TranslatePipe } from '@ngx-translate/core';

import { OrdineMissioneService, StoriaOrdine } from './ordine-missione.service';
import { IconaComponent } from '../../../shared/icona/icona.component';

/**
 * Pulsante "Cronologia" con la finestra dei respingimenti dell'ordine
 * (tipo missione 'OR' per l'ordine, 'RI' per il rimborso).
 */
@Component({
  selector: 'app-cronologia-ordine',
  imports: [IconaComponent, FinestraComponent, DataItPipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button class="btn btn-link btn-xs" type="button" data-testid="cronologia" (click)="apri()">
      <app-icona nome="schedule" /> {{ 'missione.form.history-respingi' | translate }}
    </button>
    <ng-template #finestra>
      <app-finestra #f [titolo]="'missione.form.history-respingi' | translate">
        <div data-testid="finestra-cronologia">
          @if (storie(); as elenco) {
            <table class="table cronologia">
              <thead>
                <tr>
                  <th>{{ 'missione.form.data' | translate }}</th>
                  <th>{{ 'missione.form.fase-respingi' | translate }}</th>
                  <th>{{ 'main.userid' | translate }}</th>
                  <th>{{ 'main.comment' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (s of elenco; track $index) {
                  <tr>
                    <td>{{ s.dataInserimento | dataIt: 'dd/MM/yyyy HH:mm:ss' }}</td>
                    <td><span>{{ 'missione.form.' + s.translateStatoFlusso | translate }}</span></td>
                    <td>{{ s.uidInsert }}</td>
                    <td>{{ s.motivoRespingi }}</td>
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <p class="vuoto">{{ 'missione.form.no-history-respingi' | translate }}</p>
          }
        </div>
        <div finestra-azioni>
          <button class="btn btn-outline-primary btn-xs" type="button" (click)="f.chiudi()">{{ 'global.button.close' | translate }}</button>
        </div>
      </app-finestra>
    </ng-template>
  `,
  styles: `
    .cronologia {
      margin-bottom: 0;
      font-size: 1rem;
    }
    .cronologia th,
    .cronologia td {
      padding: 6px 10px;
      text-align: center;
      border-bottom: 1px solid var(--tema-outline-variant, #d9dadb);
    }
    .cronologia th {
      font-weight: 600;
      background: #f3f7fc;
    }
    .vuoto {
      text-align: center;
    }
  `,
})
export class CronologiaOrdineComponent {
  private readonly servizio = inject(OrdineMissioneService);
  private readonly dialog = inject(Dialog);

  readonly idMissione = input<number | undefined>();
  /** 'OR' ordine di missione, 'RI' rimborso. */
  readonly tipoMissione = input<'OR' | 'RI'>('OR');
  private readonly finestra = viewChild.required<TemplateRef<unknown>>('finestra');
  readonly storie = signal<StoriaOrdine[] | null>(null);

  apri(): void {
    const id = this.idMissione();
    if (!id) return;
    this.servizio.cronologia(id, this.tipoMissione()).subscribe((dati) => {
      this.storie.set(dati);
      this.dialog.open(this.finestra(), { width: 'min(860px, 95vw)', panelClass: 'finestra-pannello' });
    });
  }
}
