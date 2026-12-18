import { DataItPipe } from '../../core/date/date-utils.service';
import { HttpClient, HttpEventType, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TooltipDirective } from '../../shared/tooltip/tooltip.directive';
import { TranslatePipe } from '@ngx-translate/core';

import { isApplicationError } from '../../core/http/app-error.interceptor';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';
import { IconaComponent } from '../../shared/icona/icona.component';
import { BarraAvanzamentoComponent } from '../../shared/caricamento/barra-avanzamento.component';
import { ErroreCaricamentoComponent } from '../../shared/errore-caricamento/errore-caricamento.component';
import { ScheletroComponent } from '../../shared/scheletro/scheletro.component';

/** Manuale caricato su documentale (CMISFileAttachmentComplete). */
export interface Manuale {
  id: string;
  nomeFile: string;
  version?: string;
  date?: string | number;
}

/** Limite di dimensione dei manuali. */
const MAX_SIZE = 10 * 1024 * 1024;

/**
 * Elenco dei manuali (rotta '#/manual'). Gli amministratori possono caricarli ed eliminarli.
 */
@Component({
  selector: 'app-manual',
  imports: [IconaComponent, DataItPipe, BarraAvanzamentoComponent, ErroreCaricamentoComponent, ScheletroComponent, TooltipDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './manual.component.html',
  styleUrl: './manual.component.scss',
})
export class ManualComponent {
  private readonly http = inject(HttpClient);
  private readonly ui = inject(UiService);
  private readonly session = inject(SessioneAppService);

  readonly admin = this.session.isAdmin();
  readonly columns = this.admin ? ['nomeFile', 'version', 'date', 'azioni'] : ['nomeFile', 'version', 'date'];
  /** Elenco dei manuali con httpResource; caricamento ed eliminazione lo aggiornano con la risposta del server. */
  protected readonly elenco = httpResource<Manuale[]>(() => 'api/rest/manual');
  readonly manuali = computed(() => (this.elenco.hasValue() ? (this.elenco.value() ?? []) : null));
  /** Avanzamento del caricamento in percentuale, null se nessun caricamento in corso. */
  readonly upload = signal<number | null>(null);

  /** Il download avviene con un link: il browser manda da solo il cookie del login, nessun token nella URL. */
  downloadUrl(m: Manuale): string {
    const params = new URLSearchParams({ id: m.id });
    return `api/rest/public/getAttachment?${params}`;
  }

  onFile(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_SIZE) {
      this.ui.error(`Il file ${file.name} supera la dimensione massima consentita (10 MB).`);
      return;
    }
    const body = new FormData();
    body.append('file', file, file.name);
    this.upload.set(0);
    this.http.post<Manuale[]>('api/rest/public/manual/upload', body, { reportProgress: true, observe: 'events' }).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.upload.set(Math.round((100 * event.loaded) / event.total));
        } else if (event.type === HttpEventType.Response) {
          this.upload.set(null);
          if (Array.isArray(event.body)) this.elenco.set(event.body);
        }
      },
      error: (err) => {
        this.upload.set(null);
        if (!isApplicationError(err)) this.ui.error(`Errore nel caricamento del manuale ${file.name}.`);
      },
    });
  }

  confirmDelete(m: Manuale): void {
    this.ui.confirmCRUD(`Confermi l'eliminazione del manuale ${m.nomeFile}?`, () =>
      this.http.delete<Manuale[]>('api/rest/manual', { params: { id: m.id } }).subscribe({ next: (l) => this.elenco.set(l ?? []), error: () => undefined }),
    );
  }
}
