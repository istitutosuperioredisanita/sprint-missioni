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
  templateUrl: './info-account.component.html',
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
