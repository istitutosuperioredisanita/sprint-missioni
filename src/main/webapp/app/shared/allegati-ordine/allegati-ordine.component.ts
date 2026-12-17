import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { TooltipDirective } from '../tooltip/tooltip.directive';
import { TranslatePipe } from '@ngx-translate/core';

import { isApplicationError } from '../../core/http/app-error.interceptor';
import { ModificheService } from '../../core/routing/modifiche-non-salvate';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';
import { IconaComponent } from '../icona/icona.component';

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
  imports: [IconaComponent, TooltipDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../elenco/sezione.scss',
  styles: `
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
      background: var(--tema-surface-container-low, #f3f7fc);
    }
    .allegati a {
      flex: 1;
      overflow-wrap: anywhere;
    }
    .allegati__elimina {
      color: var(--tema-error, #cc334d);
    }
    .allegati__vuoto {
      margin: 0 0 12px;
      color: var(--tema-on-surface-variant, #5d7083);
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
                <app-icona nome="download" />
                <a target="_blank" [href]="link(a)" [appTooltip]="'rimborso-missione-dettagli.form.dettaglio-spese.download-file' | translate">{{ a.nomeFile }}</a>
                @if (eliminabili()) {
                  <button type="button" class="btn btn-icona allegati__elimina" (click)="elimina(a)" data-testid="elimina-allegato"
                          [appTooltip]="'rimborso-missione-dettagli.form.dettaglio-spese.remove-file' | translate"
                          [attr.aria-label]="'rimborso-missione-dettagli.form.dettaglio-spese.remove-file' | translate">
                    <app-icona nome="delete" />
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
          <button class="btn btn-outline-primary btn-xs" type="button" [disabled]="caricamento()" (click)="file.click()">
            <app-icona nome="add" /> {{ caricamento() ? 'Caricamento…' : 'Aggiungi Allegato' }}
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
  /** Un allegato caricato o eliminato e' una modifica della pagina: uscendo si chiede conferma. */
  private readonly modifiche = inject(ModificheService);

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
    return `api/rest/public/getAttachment?id=${encodeURIComponent(a.id)}`;
  }

  elimina(a: AllegatoOrdine): void {
    this.ui.confirmCRUD(`Confermi l'eliminazione del file ${a.nomeFile}?`, () => {
      this.session.setRootValue('salvataggio', true);
      this.http.delete(this.urlEliminazione(), { params: { id: a.id, [this.parametroEliminazione()]: this.idOrdine() } }).subscribe({
        next: () => {
          this.allegati.update((l) => l.filter((x) => x.id !== a.id));
          this.modifiche.segna();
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
    const url = `${this.urlCaricamento()}${this.idOggetto()}`;
    this.caricamento.set(true);
    this.session.setRootValue('salvataggio', true);
    this.http.post<AllegatoOrdine>(url, form).subscribe({
      next: (a) => {
        this.caricamento.set(false);
        this.session.setRootValue('salvataggio', false);
        if (a && a.idMissione === this.idOggetto()) this.allegati.update((l) => [...l, a]);
        this.modifiche.segna();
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
