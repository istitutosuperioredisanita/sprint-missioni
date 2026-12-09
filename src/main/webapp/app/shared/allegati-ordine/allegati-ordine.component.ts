import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { isApplicationError } from '../../core/http/app-error.interceptor';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';

export interface AllegatoOrdine {
  id: string;
  nomeFile: string;
  idMissione?: number;
}

/** Dimensione massima degli allegati nelle pagine dell'ordine (500 KB). */
const LIMITE = 500000;

/**
 * Allegati di una richiesta collegata all'ordine (taxi, auto a noleggio, anticipo): elenco con download,
 * eliminazione e caricamento:
 * GET viewAttachments, DELETE api/rest/ordine/deleteAttachment, POST multipart all'URL di upload.
 */
@Component({
  selector: 'app-allegati-ordine',
  imports: [MatIconModule, MatButtonModule, MatTooltipModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../elenco/sezione.scss',
  styles: `
    .sezione--allegati {
      --sezione: #a8d5ba;
    }
    .allegati {
      list-style: none;
      margin: 0 0 12px;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .allegati li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 8px;
      border-radius: 8px;
      background: var(--mat-sys-surface-container-low, #f3f3f6);
    }
    .allegati a {
      flex: 1;
      overflow-wrap: anywhere;
    }
    .allegati__elimina {
      color: var(--mat-sys-error, #ba1a1a);
    }
    .allegati__vuoto {
      margin: 0 0 12px;
      color: var(--mat-sys-on-surface-variant, #44474e);
    }
    .allegati__file {
      display: none;
    }
    .allegati--compatto {
      margin: 8px 0 0;
      border-style: dashed;
      .sezione__corpo {
        padding: 8px 12px;
      }
    }
  `,
  template: `
    <section class="sezione sezione--allegati" [class.allegati--compatto]="compatto()" data-testid="allegati">
      @if (!compatto()) {
        <h3 class="sezione__titolo">{{ titolo() }}</h3>
      }
      <div class="sezione__corpo">
        @if (allegati().length) {
          <ul class="allegati">
            @for (a of allegati(); track a.id) {
              <li>
                <mat-icon>download</mat-icon>
                <a target="_blank" [href]="link(a)" [matTooltip]="'rimborso-missione-dettagli.form.dettaglio-spese.download-file' | translate">{{ a.nomeFile }}</a>
                @if (eliminabili()) {
                  <button mat-icon-button type="button" class="allegati__elimina" (click)="elimina(a)" data-testid="elimina-allegato"
                          [matTooltip]="'rimborso-missione-dettagli.form.dettaglio-spese.remove-file' | translate"
                          [attr.aria-label]="'rimborso-missione-dettagli.form.dettaglio-spese.remove-file' | translate">
                    <mat-icon>delete</mat-icon>
                  </button>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="allegati__vuoto">{{ compatto() ? 'Nessun Allegato Disponibile' : 'Nessun allegato.' }}</p>
        }
        @if (caricabili()) {
          <input #file class="allegati__file" type="file" data-testid="upload" (change)="carica($event)" />
          <button mat-stroked-button type="button" [disabled]="caricamento()" (click)="file.click()">
            <mat-icon>add</mat-icon> {{ caricamento() ? 'Caricamento…' : 'Aggiungi Allegato' }}
          </button>
        }
      </div>
    </section>
  `,
})
export class AllegatiOrdineComponent {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessioneAppService);
  private readonly ui = inject(UiService);

  /** Id della richiesta (taxi, auto a noleggio, anticipo). */
  readonly idOggetto = input.required<number>();
  /** Id dell'ordine (o del rimborso) di missione, per la cancellazione. */
  readonly idOrdine = input.required<number | string>();
  /** URL di cancellazione: api/rest/ordine/deleteAttachment per l'ordine, api/rest/deleteAttachment per il rimborso. */
  readonly urlEliminazione = input('api/rest/ordine/deleteAttachment');
  /** Nome del parametro con l'id della missione nella cancellazione (idOrdine o idRimborsoMissione). */
  readonly parametroEliminazione = input('idOrdine');
  /** Titolo del riquadro. */
  readonly titolo = input('Allegati');
  /** Riquadro senza titolo, dentro una riga (allegati del dettaglio di spesa del rimborso). */
  readonly compatto = input(false);
  /** es. api/rest/ordineMissione/taxi/viewAttachments/ */
  readonly urlElenco = input.required<string>();
  /** es. api/rest/public/ordineMissione/taxi/uploadAllegati?idTaxi= */
  readonly urlCaricamento = input.required<string>();
  /** Pulsante cestino (!isOrdineMissioneConfermato && validazione == 'N'). */
  readonly eliminabili = input(false);
  /** Pulsante "Aggiungi Allegato" (!disabilita && (!validazione || validazione == 'N')). */
  readonly caricabili = input(false);

  readonly allegati = signal<AllegatoOrdine[]>([]);
  readonly caricamento = signal(false);

  constructor() {
    effect(() => {
      const id = this.idOggetto();
      const url = this.urlElenco();
      untracked(() =>
        this.http.get<AllegatoOrdine[] | null>(url + id).subscribe({
          next: (l) => this.allegati.set(l ?? []),
          error: () => this.allegati.set([]),
        }),
      );
    });
  }

  link(a: AllegatoOrdine): string {
    return `api/rest/public/getAttachment?id=${encodeURIComponent(a.id)}&token=${this.session.token() ?? ''}`;
  }

  elimina(a: AllegatoOrdine): void {
    this.ui.confirmCRUD(`Confermi l'eliminazione del file ${a.nomeFile}?`, () => {
      this.session.setRootValue('salvataggio', true);
      this.http.delete(this.urlEliminazione(), { params: { id: a.id, [this.parametroEliminazione()]: this.idOrdine() } }).subscribe({
        next: () => {
          this.allegati.update((l) => l.filter((x) => x.id !== a.id));
          this.session.setRootValue('salvataggio', false);
          this.ui.ok();
        },
        error: () => this.session.setRootValue('salvataggio', false),
      });
    },
    );
  }

  carica(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > LIMITE) {
      this.ui.error(
        `Errore nel caricamento del file. Il file ha dimensioni di ${file.size} byte ed è più grande del limite previsto ${LIMITE} byte (${Math.round(LIMITE / 1048576)} MB).`,
      );
      return;
    }
    const form = new FormData();
    form.append('file', file, file.name);
    const url = `${this.urlCaricamento()}${this.idOggetto()}&token=${this.session.token() ?? ''}`;
    this.caricamento.set(true);
    this.session.setRootValue('salvataggio', true);
    this.http.post<AllegatoOrdine>(url, form).subscribe({
      next: (a) => {
        this.caricamento.set(false);
        this.session.setRootValue('salvataggio', false);
        if (a && a.idMissione === this.idOggetto()) this.allegati.update((l) => [...l, a]);
      },
      error: (err: HttpErrorResponse) => {
        this.caricamento.set(false);
        this.session.setRootValue('salvataggio', false);
        if (isApplicationError(err)) return;
        const testo = typeof err.error === 'string' ? err.error : err.error ? JSON.stringify(err.error) : '';
        this.ui.error(testo ? `Errore nel caricamento del file. ${testo}` : 'Errore generico nel caricamento del file.');
      },
    });
  }
}
