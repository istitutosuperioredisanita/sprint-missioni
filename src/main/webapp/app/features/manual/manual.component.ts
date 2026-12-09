import { DataItPipe } from '../../core/date/date-utils.service';
import { HttpClient, HttpEventType } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { AccessTokenService } from '../../core/auth/access-token.service';
import { isApplicationError } from '../../core/http/app-error.interceptor';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';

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
  imports: [MatIconModule, DataItPipe, MatButtonModule, MatProgressBarModule, MatProgressSpinnerModule, MatTableModule, MatTooltipModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './manual.component.html',
  styleUrl: './manual.component.scss',
})
export class ManualComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly ui = inject(UiService);
  private readonly session = inject(SessioneAppService);
  private readonly tokens = inject(AccessTokenService);

  readonly admin = this.session.isAdmin();
  readonly columns = this.admin ? ['nomeFile', 'version', 'date', 'azioni'] : ['nomeFile', 'version', 'date'];
  readonly manuali = signal<Manuale[] | null>(null);
  readonly failed = signal(false);
  /** Avanzamento del caricamento in percentuale, null se nessun caricamento in corso. */
  readonly upload = signal<number | null>(null);

  ngOnInit(): void {
    this.load(this.http.get<Manuale[]>('api/rest/manual'));
  }

  /** Il download avviene con un link: il token va nella URL (api/rest/public/getAttachment). */
  downloadUrl(m: Manuale): string {
    const params = new URLSearchParams({ id: m.id, token: this.tokens.getToken() ?? '' });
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
          if (Array.isArray(event.body)) this.manuali.set(event.body);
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
      this.load(this.http.delete<Manuale[]>('api/rest/manual', { params: { id: m.id } })),
    );
  }

  private load(request: Observable<Manuale[]>): void {
    request.subscribe({
      next: (list) => {
        this.failed.set(false);
        this.manuali.set(list ?? []);
      },
      error: () => {
        if (this.manuali() === null) this.failed.set(true);
      },
    });
  }
}
