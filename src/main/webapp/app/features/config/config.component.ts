import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { isApplicationError } from '../../core/http/app-error.interceptor';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';
import { IconaComponent } from '../../shared/icona/icona.component';

/** Operazione di manutenzione: etichetta tradotta, icona e chiamata GET al backend. */
interface Operazione {
  id: string;
  label: string;
  icona: string;
  url: string;
}

/** Operazioni di ConfigResource e DatiIstitutoResource, nell'ordine dei pulsanti. */
export const OPERAZIONI: Operazione[] = [
  { id: 'refresh', label: 'config.refresh.button', icona: 'refresh', url: 'api/rest/config/refresh' },
  { id: 'refreshCache', label: 'config.refreshCache.button', icona: 'refresh', url: 'api/rest/config/refreshCache' },
  { id: 'refreshCacheTerzoCompenso', label: 'config.refreshCacheTerzoCompenso.button', icona: 'refresh', url: 'api/rest/config/refreshCacheTerzoCompenso' },
  { id: 'ribaltaDatiIstituti', label: 'config.ribalta-dati-istituti.button', icona: 'refresh', url: 'api/rest/datiIstituto/ribalta' },
  { id: 'resendQueue', label: 'config.rimanda-coda.button', icona: 'send', url: 'api/rest/config/resendQueue' },
  { id: 'populateSigner', label: 'config.populate-signer.button', icona: 'send', url: 'api/rest/config/populateSignerMissioni' },
  { id: 'personaleNonDipendente', label: 'config.update-freelance.button', icona: 'send', url: 'api/rest/config/aggiornaPersonaleNonDipendente' },
];

/**
 * Manutenzione per gli amministratori (rotta '#/config'): aggiornamento delle cache, code e messaggio in home.
 */
@Component({
  selector: 'app-config',
  imports: [IconaComponent, FormField, MatFormFieldModule, MatInputModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../shared/elenco/sezione.scss',
  styles: `
    .config__titolo {
      font-size: 24px;
      line-height: 32px;
      font-weight: 700;
      color: #1a1c20;
      margin: 4px 0 16px;
    }
    .config__esito {
      padding: 12px 16px;
      margin-bottom: 16px;
      border-radius: 8px;
      background: var(--mat-sys-tertiary-container, #e6f5ee);
      color: var(--mat-sys-on-tertiary-container, #00573a);
    }
    .config__operazioni {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 12px;
    }
    .config__operazioni button {
      justify-content: flex-start;
      height: auto;
      min-height: 40px;
      padding: 8px 16px;
      text-align: left;
      white-space: normal;
    }
    .config__messaggio {
      width: 100%;
    }
  `,
  template: `
    <section class="mat-typography">
      <h2 class="config__titolo">{{ 'config.title' | translate }}</h2>
      @if (esito()) {
        <p class="config__esito" role="status" data-testid="esito">{{ 'global.messages.success_refresh' | translate }}</p>
      }

      <section class="sezione">
        <h3 class="sezione__titolo">Operazioni</h3>
        <div class="sezione__corpo config__operazioni">
          @for (op of operazioni; track op.id) {
            <button class="btn btn-outline-primary btn-xs" type="button" [disabled]="inCorso() === op.id" (click)="esegui(op)" [attr.data-testid]="op.id">
              <app-icona [nome]="op.icona" />&nbsp;<span>{{ op.label | translate }}</span>
            </button>
          }
        </div>
      </section>

      <section class="sezione">
        <h3 class="sezione__titolo">{{ 'global.home-message' | translate }}</h3>
        <div class="sezione__corpo">
          <mat-form-field class="config__messaggio">
            <mat-label>{{ 'global.home-message' | translate }}</mat-label>
            <textarea matInput rows="3" [formField]="modulo.messaggio" data-testid="messaggio"></textarea>
          </mat-form-field>
          <button class="btn btn-primary btn-xs" type="button" (click)="inviaMessaggio()" data-testid="invia-messaggio">
            <app-icona nome="send" />&nbsp;{{ 'config.sendMessage.button' | translate }}
          </button>
        </div>
      </section>
    </section>
  `,
})
export class ConfigComponent {
  private readonly http = inject(HttpClient);
  private readonly ui = inject(UiService);
  private readonly session = inject(SessioneAppService);

  readonly operazioni = OPERAZIONI;
  readonly esito = signal(false);
  readonly inCorso = signal<string | null>(null);
  private readonly testo = signal({ messaggio: '' });
  protected readonly modulo = form(this.testo);

  esegui(op: Operazione): void {
    this.chiama(op.id, this.http.get(op.url));
  }

  /**
   * Il messaggio va nel corpo della richiesta come testo. Indirizzo senza barra finale: con Spring Boot 3
   * 'config/message/' non corrisponde piu' a '/rest/config/message' (404).
   */
  inviaMessaggio(): void {
    this.chiama('messaggio', this.http.post('api/rest/config/message', this.testo().messaggio, { headers: { 'Content-Type': 'application/json' } }));
  }

  private chiama(id: string, obs: Observable<unknown>): void {
    this.esito.set(false);
    this.inCorso.set(id);
    this.session.setRootValue('salvataggio', true);
    obs.subscribe({
      next: () => {
        this.inCorso.set(null);
        this.session.setRootValue('salvataggio', false);
        this.esito.set(true);
      },
      error: (err) => {
        this.inCorso.set(null);
        this.session.setRootValue('salvataggio', false);
        if (!isApplicationError(err)) this.ui.error("Errore durante l'operazione.");
      },
    });
  }
}
