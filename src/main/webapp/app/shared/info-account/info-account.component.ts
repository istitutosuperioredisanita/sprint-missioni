import { DataItPipe } from '../../core/date/date-utils.service';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { AccountUtente } from '../../core/modelli/modelli';

/**
 * Riquadro "Informazioni anagrafiche" del dipendente, con la striscia del colore di sezione come nel resto dell'app.
 */
@Component({
  selector: 'app-info-account',
  imports: [DataItPipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sezione sezione--anagrafica">
      <h3 class="sezione__titolo">{{ 'missione.form.box-info' | translate }}</h3>
      <div class="info">
        <dl>
          <dt>{{ 'accountBanner.form.utente' | translate }}</dt>
          <dd>{{ dati().nominativo }}</dd>
          <dt>{{ 'accountBanner.form.luogo-data-nascita' | translate }}</dt>
          <dd>{{ dati().luogoNascita }} - {{ dati().dataNascita | dataIt: 'dd/MM/yyyy' }}</dd>
          <dt>{{ 'accountBanner.form.comune-residenza' | translate }}</dt>
          <dd>{{ dati().residenza }}</dd>
        </dl>
        <dl>
          <dt>{{ 'accountBanner.form.codice-fiscale' | translate }}</dt>
          <dd>{{ dati().codiceFiscale }}</dd>
          <dt>{{ 'accountBanner.form.datore-lavoro' | translate }}</dt>
          <dd>{{ dati().struttura }}</dd>
          <dt>{{ 'accountBanner.form.qualifica-livello' | translate }}</dt>
          <dd>{{ dati().qualifica }} / {{ dati().livello }}</dd>
        </dl>
      </div>
    </section>
  `,
  styleUrl: '../elenco/sezione.scss',
  styles: `
    .info {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 0 24px;
      padding: 12px 16px;
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 16px;
      margin: 0;
    }
    dt {
      color: var(--mat-sys-on-surface-variant, #44474e);
      font-weight: 500;
    }
    dd {
      margin: 0;
    }
    /* Telefono: un'unica colonna, con le etichette dei due gruppi allineate. */
    @media (max-width: 599px) {
      .info {
        grid-template-columns: max-content 1fr;
        gap: 4px 16px;
      }
      dl {
        display: contents;
      }
      dd {
        overflow-wrap: anywhere;
      }
    }
  `,
})
export class InfoAccountComponent {
  readonly account = input.required<AccountUtente>();

  readonly dati = computed(() => {
    const a = this.account() as AccountUtente & Record<string, string | undefined>;
    return {
      nominativo: `${a.lastName ?? ''} ${a.firstName ?? ''}${a['matricola'] ? `(${a['matricola']})` : ''}`,
      luogoNascita: a['comune_nascita'],
      dataNascita: a['data_nascita'],
      residenza: a['comune_residenza'],
      codiceFiscale: a['codice_fiscale'],
      struttura: a['struttura_appartenenza'],
      qualifica: (a['profilo'] ?? '').trim(),
      livello: a['livello'],
    };
  });
}
