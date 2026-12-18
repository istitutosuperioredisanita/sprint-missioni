import { HttpClient, HttpErrorResponse, HttpEventType, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { TooltipDirective } from '../tooltip/tooltip.directive';
import { TranslatePipe } from '@ngx-translate/core';

import { isApplicationError } from '../../core/http/app-error.interceptor';
import { ModificheService } from '../../core/routing/modifiche-non-salvate';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';
import { IconaComponent } from '../icona/icona.component';
import { BarraAvanzamentoComponent } from '../caricamento/barra-avanzamento.component';
import { ErroreCaricamentoComponent } from '../errore-caricamento/errore-caricamento.component';
import { ScheletroComponent } from '../scheletro/scheletro.component';

export interface AllegatoOrdine {
  id: string;
  nomeFile: string;
  idMissione?: number;
}

/** Dimensione massima degli allegati nelle pagine dell'ordine (500 KB). */
const LIMITE = 500000;

/** File in caricamento: nome, dimensione e percentuale inviata. */
interface FileInCaricamento {
  chiave: number;
  nome: string;
  dimensione: string;
  percentuale: number;
}

let prossimaChiave = 0;

/** Dimensione leggibile: "820 B", "12,4 KB", "1,2 MB". */
export function dimensioneLeggibile(byte: number): string {
  if (byte < 1024) return `${byte} B`;
  const kb = byte / 1024;
  const formato = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 1 });
  return kb < 1024 ? `${formato(kb)} KB` : `${formato(kb / 1024)} MB`;
}

/**
 * Allegati di una richiesta collegata all'ordine (taxi, auto a noleggio, anticipo): elenco con download,
 * eliminazione e caricamento:
 * GET viewAttachments (httpResource: in caso di errore avviso con "Riprova" nel riquadro),
 * DELETE api/rest/ordine/deleteAttachment, POST multipart all'URL di upload.
 * I file si scelgono con il pulsante o si trascinano sul riquadro (anche piu' di uno); ognuno mostra nome,
 * dimensione e una barra di avanzamento finche' il server non risponde.
 */
@Component({
  selector: 'app-allegati-ordine',
  host: { '[attr.data-salvato-subito]': "segnaModifiche() ? null : ''" },
  imports: [IconaComponent, BarraAvanzamentoComponent, ErroreCaricamentoComponent, ScheletroComponent, TooltipDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './allegati-ordine.component.scss',
  templateUrl: './allegati-ordine.component.html',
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
  /**
   * Caricare o eliminare un file conta come modifica della pagina ("Esci senza salvare" con "Chiudi"). Nelle
   * autorizzazioni aggiuntive no: i file si salvano subito e la pagina si chiude senza domande.
   */
  readonly segnaModifiche = input(true);

  /** Elenco dal server (httpResource): si ricarica da solo se cambia la richiesta, "Riprova" in caso di errore. */
  protected readonly elenco = httpResource<AllegatoOrdine[] | null>(() => this.urlElenco() + this.idOggetto());
  /** Allegati mostrati: quelli del server, aggiornati dopo caricamenti ed eliminazioni. */
  readonly allegati = computed(() => (this.elenco.hasValue() ? (this.elenco.value() ?? []) : []));
  /** File in invio, ognuno con la sua barra. */
  protected readonly inCaricamento = signal<FileInCaricamento[]>([]);
  readonly caricamento = computed(() => this.inCaricamento().length > 0);
  /** Un file trascinato e' sopra il riquadro. */
  protected readonly trascinamento = signal(false);

  link(a: AllegatoOrdine): string {
    return `api/rest/public/getAttachment?id=${encodeURIComponent(a.id)}`;
  }

  elimina(a: AllegatoOrdine): void {
    this.ui.confirmCRUD(`Confermi l'eliminazione del file ${a.nomeFile}?`, () => {
      this.session.setRootValue('salvataggio', true);
      this.http.delete(this.urlEliminazione(), { params: { id: a.id, [this.parametroEliminazione()]: this.idOrdine() } }).subscribe({
        next: () => {
          this.elenco.update((l) => (l ?? []).filter((x) => x.id !== a.id));
          if (this.segnaModifiche()) this.modifiche.segna();
          this.session.setRootValue('salvataggio', false);
          this.ui.ok();
        },
        error: () => this.session.setRootValue('salvataggio', false),
      });
    },
    );
  }

  scegli(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = [...(input.files ?? [])];
    input.value = '';
    this.carica(file);
  }

  protected entra(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    this.trascinamento.set(true);
  }

  protected esce(event: DragEvent): void {
    // uscendo verso un elemento interno al riquadro il trascinamento continua
    const verso = event.relatedTarget as Node | null;
    if (verso && (event.currentTarget as HTMLElement).contains(verso)) return;
    this.trascinamento.set(false);
  }

  protected rilascia(event: DragEvent): void {
    event.preventDefault();
    this.trascinamento.set(false);
    this.carica([...(event.dataTransfer?.files ?? [])]);
  }

  /** Invia i file uno per uno: quelli troppo grandi si segnalano e si saltano. */
  carica(file: File[]): void {
    const troppoGrandi = file.filter((f) => f.size > LIMITE);
    if (troppoGrandi.length) {
      const f = troppoGrandi[0];
      this.ui.error(
        `Errore nel caricamento del file ${f.name}. Il file ha dimensioni di ${f.size} byte ed è più grande del limite previsto ${LIMITE} byte (${Math.round(LIMITE / 1048576)} MB).`,
      );
    }
    for (const f of file.filter((x) => x.size <= LIMITE)) this.invia(f);
  }

  private invia(file: File): void {
    const form = new FormData();
    form.append('file', file, file.name);
    const url = `${this.urlCaricamento()}${this.idOggetto()}`;
    const voce: FileInCaricamento = { chiave: prossimaChiave++, nome: file.name, dimensione: dimensioneLeggibile(file.size), percentuale: 0 };
    const aggiorna = (percentuale: number) =>
      this.inCaricamento.update((l) => l.map((v) => (v.chiave === voce.chiave ? { ...v, percentuale } : v)));
    const togli = () => {
      this.inCaricamento.update((l) => l.filter((v) => v.chiave !== voce.chiave));
      if (!this.caricamento()) this.session.setRootValue('salvataggio', false);
    };
    this.inCaricamento.update((l) => [...l, voce]);
    this.session.setRootValue('salvataggio', true);
    this.http.post<AllegatoOrdine>(url, form, { reportProgress: true, observe: 'events' }).subscribe({
      next: (e) => {
        if (e.type === HttpEventType.UploadProgress && e.total) aggiorna(Math.round((100 * e.loaded) / e.total));
        if (e.type !== HttpEventType.Response) return;
        togli();
        const a = e.body;
        if (a && a.idMissione === this.idOggetto()) this.elenco.update((l) => [...(l ?? []), a]);
        if (this.segnaModifiche()) this.modifiche.segna();
      },
      error: (err: HttpErrorResponse) => {
        togli();
        if (isApplicationError(err)) return;
        const testo = typeof err.error === 'string' ? err.error : err.error ? JSON.stringify(err.error) : '';
        this.ui.error(testo ? `Errore nel caricamento del file. ${testo}` : 'Errore generico nel caricamento del file.');
      },
    });
  }
}
