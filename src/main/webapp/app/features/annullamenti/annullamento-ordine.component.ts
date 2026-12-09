import { DataItPipe } from '../../core/date/date-utils.service';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { InfoAccountComponent } from '../../shared/info-account/info-account.component';
import { RiepilogoMissioneComponent } from '../../shared/riepilogo-missione/riepilogo-missione.component';
import { UtenteLavoroComponent } from '../../shared/utente-lavoro/utente-lavoro.component';
import { AnnullamentoBase, formatoData, uoSpeciale } from './annullamento-base';
import { AnnullamentoOrdine, MandatoAnticipo, Missione } from './annullamenti.service';
import { StatoAnnullamentoComponent } from './stato-annullamento.component';

/**
 * Annullamento di un ordine di missione (rotta '#/annullamento-ordine-missione/:idMissione?/:validazione?').
 */
@Component({
  selector: 'app-annullamento-ordine',
  imports: [MatIconModule, 
    FormField,
    DataItPipe,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    InfoAccountComponent,
    RiepilogoMissioneComponent,
    StatoAnnullamentoComponent,
    UtenteLavoroComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './annullamento-ordine.component.html',
  styleUrls: ['../../shared/elenco/sezione.scss', './annullamenti.scss'],
})
export class AnnullamentoOrdineComponent extends AnnullamentoBase<AnnullamentoOrdine, Missione> {
  protected readonly tipo = 'ordine' as const;
  protected readonly campoMissione = 'ordineMissione' as const;
  protected readonly campoIdMissione = 'idOrdineMissione' as const;

  readonly mandato = signal<MandatoAnticipo | null>(null);

  protected daAnnullare(user: string): Observable<Missione[]> {
    return this.service.ordiniDaAnnullare(user);
  }

  protected nome(): string {
    return 'Annullamento Ordine di Missione';
  }

  /** Non modificabile: definitivo, approvato, annullato o confermato e gia' alla firma. */
  protected bloccato(a: AnnullamentoOrdine): boolean {
    return (
      a.stato === 'DEF' ||
      a.statoFlusso === 'APP' ||
      a.stato === 'ANN' ||
      (a.stato === 'CON' && ['INV', 'FPF', 'APP'].includes(a.statoFlusso ?? ''))
    );
  }

  protected abilitatoValidare(uo: string | undefined): boolean {
    return !!uoSpeciale(this.session.account(), uo)?.some((u) => u.ordine_da_validare === 'S');
  }

  protected override caricato(a: AnnullamentoOrdine): void {
    this.campi.update((c) => ({ ...c, consentiRimborso: a.consentiRimborso === 'S' }));
    this.mandato.set(null);
    const idOrdine = a.ordineMissione?.id;
    if (!idOrdine) return;
    this.service.mandatoAnticipo(idOrdine).subscribe((m) =>
      this.mandato.set(m ? { ...m, anticipoRicevuto: m.anticipoRicevuto || 'N' } : null),
    );
  }

  protected override valori(): Partial<AnnullamentoOrdine> {
    return { ...super.valori(), consentiRimborso: this.campi().consentiRimborso ? 'S' : 'N' };
  }


  conferma(): void {
    const m = this.missione();
    this.ui.confirmCRUD(
      `Si sta per confermare l'Annullamento dell'Ordine di Missione Numero: ${m?.numero} del ${formatoData(m?.dataInserimento)}. ` +
        "L'operazione avvierà il processo di autorizzazione e la richiesta di annullamento non sarà più modificabile. Si desidera Continuare?",
      () => this.invia('N', "Annullamento Ordine di Missione confermato e inviato all'approvazione."),
    );
  }

  valida(): void {
    this.invia('S', "Annullamento Ordine di Missione confermato e inviato all'approvazione.");
  }

  respingi(): void {
    this.invia('R', 'Annullamento Ordine di Missione respinto al mittente.');
  }
}
