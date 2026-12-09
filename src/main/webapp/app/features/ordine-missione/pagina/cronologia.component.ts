import { DataItPipe } from '../../../core/date/date-utils.service';
import { ChangeDetectionStrategy, Component, inject, input, signal, TemplateRef, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { OrdineMissioneService, StoriaOrdine } from './ordine-missione.service';

/**
 * Pulsante "Cronologia" con la finestra dei respingimenti dell'ordine
 * (tipo missione 'OR' per l'ordine, 'RI' per il rimborso).
 */
@Component({
  selector: 'app-cronologia-ordine',
  imports: [MatIconModule, DataItPipe, MatButtonModule, MatDialogModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button mat-button type="button" data-testid="cronologia" (click)="apri()">
      <mat-icon>schedule</mat-icon> {{ 'missione.form.history-respingi' | translate }}
    </button>
    <ng-template #finestra>
      <h2 mat-dialog-title>{{ 'missione.form.history-respingi' | translate }}</h2>
      <mat-dialog-content data-testid="finestra-cronologia">
        @if (storie(); as elenco) {
          <table class="cronologia">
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
                  <td><span [innerHTML]="'missione.form.' + s.translateStatoFlusso | translate"></span></td>
                  <td>{{ s.uidInsert }}</td>
                  <td>{{ s.motivoRespingi }}</td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <p class="vuoto">{{ 'missione.form.no-history-respingi' | translate }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button mat-dialog-close>{{ 'global.button.close' | translate }}</button>
      </mat-dialog-actions>
    </ng-template>
  `,
  styles: `
    .cronologia {
      width: 100%;
      border-collapse: collapse;
    }
    .cronologia th,
    .cronologia td {
      padding: 6px 10px;
      text-align: center;
      border-bottom: 1px solid var(--mat-sys-outline-variant, #c4c6d0);
    }
    .cronologia th {
      font-weight: 500;
      background: var(--mat-sys-surface-container, #eceef4);
    }
    .vuoto {
      text-align: center;
    }
  `,
})
export class CronologiaOrdineComponent {
  private readonly servizio = inject(OrdineMissioneService);
  private readonly dialog = inject(MatDialog);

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
      this.dialog.open(this.finestra(), { width: '860px', maxWidth: '95vw' });
    });
  }
}
