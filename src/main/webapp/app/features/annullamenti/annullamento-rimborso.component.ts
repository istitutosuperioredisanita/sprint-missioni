import { DataItPipe } from '../../core/date/date-utils.service';
import { ChangeDetectionStrategy, Component, computed, ElementRef, signal, viewChild } from '@angular/core';
import { FormField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { isApplicationError } from '../../core/http/app-error.interceptor';
import { InfoAccountComponent } from '../../shared/info-account/info-account.component';
import { RiepilogoMissioneComponent } from '../../shared/riepilogo-missione/riepilogo-missione.component';
import { UtenteLavoroComponent } from '../../shared/utente-lavoro/utente-lavoro.component';
import { AnnullamentoBase, formatoData, uoSpeciale } from './annullamento-base';
import { Allegato, AnnullamentoRimborso, MandatoAnticipo, RimborsoDaAnnullare } from './annullamenti.service';
import { StatoAnnullamentoComponent } from './stato-annullamento.component';

/** Dimensione massima degli allegati in byte (500 KB). */
const MAX_ALLEGATO = 500000;

/**
 * Annullamento di un rimborso di missione (rotta '#/annullamento-rimborso-missione/:idMissione?/:validazione?').
 * La conferma annulla subito il rimborso, anche in SIGLA.
 */
@Component({
  selector: 'app-annullamento-rimborso',
  imports: [MatIconModule, 
    FormField,
    DataItPipe,
    MatButtonModule,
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
  templateUrl: './annullamento-rimborso.component.html',
  styleUrls: ['../../shared/elenco/sezione.scss', './annullamenti.scss'],
})
export class AnnullamentoRimborsoComponent extends AnnullamentoBase<AnnullamentoRimborso, RimborsoDaAnnullare> {
  protected readonly tipo = 'rimborso' as const;
  protected readonly campoMissione = 'rimborsoMissione' as const;
  protected readonly campoIdMissione = 'idRimborsoMissione' as const;

  readonly allegati = signal<Allegato[] | null>(null);
  readonly caricamento = signal(false);
  private readonly ordineConAnticipo = signal(false);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('file');

  /** Modalita' di pagamento del rimborso e, se l'ordine aveva l'anticipo, i dati del mandato. */
  readonly mandato = computed<MandatoAnticipo | null>(() => {
    const r = this.missione();
    if (!r) return null;
    const conAnticipo = this.ordineConAnticipo();
    return {
      modpag: r.modpag,
      iban: r.iban,
      anticipoRicevuto: conAnticipo ? (r.anticipoRicevuto ?? 'N') : undefined,
      anticipoAnnoMandato: conAnticipo ? r.anticipoAnnoMandato : undefined,
      anticipoNumeroMandato: conAnticipo ? r.anticipoNumeroMandato : undefined,
      anticipoImporto: conAnticipo ? r.anticipoImporto : undefined,
    };
  });

  /** Conferma: utente speciale o che valida la UO del rimborso. */
  readonly puoConfermare = computed(
    () => this.esiste() && (!!this.session.account()?.uoForUsersSpecial?.length || this.utenteAbilitatoValidareUo()),
  );

  protected daAnnullare(user: string): Observable<RimborsoDaAnnullare[]> {
    return this.service.rimborsiDaAnnullare(user);
  }

  protected nome(): string {
    return 'Annullamento Rimborso Missione';
  }

  protected bloccato(a: AnnullamentoRimborso): boolean {
    return a.stato === 'DEF' || a.statoFlusso === 'APP' || a.stato === 'ANN';
  }

  protected abilitatoValidare(uo: string | undefined, a: AnnullamentoRimborso | null): boolean {
    return !!uoSpeciale(this.session.account(), uo)?.some((u) => u.ordine_da_validare === 'S' || a?.isUoDaValidare === 'N');
  }

  /** Il rimborso porta con se' i dati di pagamento (reloadRimborsoMissione). */
  protected override completaNuovo(a: AnnullamentoRimborso, r: RimborsoDaAnnullare): AnnullamentoRimborso {
    return { ...a, modpag: r.modpag, tipoPagamento: r.tipoPagamento, pgBanca: r.pgBanca, iban: r.iban, cdTerzoSigla: r.cdTerzoSigla };
  }

  protected override caricato(a: AnnullamentoRimborso): void {
    this.ordineConAnticipo.set(false);
    const idOrdine = a.rimborsoMissione?.ordineMissione?.id;
    if (idOrdine) this.service.mandatoAnticipo(idOrdine).subscribe((m) => this.ordineConAnticipo.set(!!m));
    this.allegati.set(null);
    if (a.id) this.service.allegatiRimborso(a.id).subscribe({ next: (l) => this.allegati.set(l), error: () => this.allegati.set([]) });
  }

  conferma(): void {
    const r = this.missione();
    this.ui.confirmCRUD(
      `Si sta per annullare il Rimborso Missione Numero: ${r?.numero} del ${formatoData(r?.dataInserimento)}. ` +
        "L'operazione cancellerà anche la missione in SIGLA. Si desidera Continuare?",
      () => this.invia('N', 'Rimborso Missione annullato.'),
    );
  }

  linkAllegato(a: Allegato): string {
    return `api/rest/public/getAttachment?id=${encodeURIComponent(a.id)}&token=${this.session.token() ?? ''}`;
  }

  scegliFile(): void {
    this.fileInput()?.nativeElement.click();
  }

  caricaAllegato(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const id = this.annullamento()?.id;
    if (!file || !id) return;
    if (file.size > MAX_ALLEGATO) {
      this.ui.error(
        `Errore nel caricamento del file. Il file ha dimensioni di ${file.size} byte ed è più grande del limite previsto ${MAX_ALLEGATO} byte.`,
      );
      return;
    }
    this.caricamento.set(true);
    this.service.caricaAllegatoRimborso(id, file, this.session.token()).subscribe({
      next: (allegato) => {
        this.caricamento.set(false);
        this.allegati.update((l) => [...(l ?? []), allegato]);
      },
      error: (err) => {
        this.caricamento.set(false);
        if (!isApplicationError(err)) this.ui.error(typeof err?.error === 'string' ? err.error : `Errore durante il caricamento del file ${file.name}.`);
      },
    });
  }

  eliminaAllegato(a: Allegato): void {
    this.ui.confirmCRUD(`Confermi l'eliminazione del file ${a.nomeFile}?`, () =>
      this.esegui(this.service.eliminaAllegatoRimborso(a.id, this.annullamento()!.id!), () => {
        this.allegati.update((l) => (l ?? []).filter((x) => x.id !== a.id));
        this.ui.ok();
      }),
    );
  }
}
