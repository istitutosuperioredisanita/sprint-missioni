import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { isApplicationError } from '../../core/http/app-error.interceptor';
import { SessioneAppService } from '../../core/sessione/sessione-app.service';
import { UiService } from '../../core/ui/ui.service';
import { IconaComponent } from '../../shared/icona/icona.component';
import { CAMPI } from '../../shared/campo';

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
  imports: [IconaComponent, FormField, ...CAMPI, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './config.component.scss',
  templateUrl: './config.component.html',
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
