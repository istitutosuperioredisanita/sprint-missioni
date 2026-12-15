import { DataItPipe } from '../../../core/date/date-utils.service';
import { FormField } from '@angular/forms/signals';
import { TooltipDirective } from '../../../shared/tooltip/tooltip.directive';
import { TranslatePipe } from '@ngx-translate/core';

import { IconaComponent } from '../../../shared/icona/icona.component';
import { AllegatiOrdineComponent } from '../../../shared/allegati-ordine/allegati-ordine.component';
import { InfoAccountComponent } from '../../../shared/info-account/info-account.component';
import { SpuntaComponent } from '../../../shared/spunta/spunta.component';
import { CAMPI } from '../../../shared/campo';

export { MezzoOrdineBase } from './mezzo-ordine-base';

export const MEZZO_IMPORTS = [
  FormField,
  DataItPipe,
  SpuntaComponent,
  ...CAMPI,
  IconaComponent,
  TooltipDirective,
  TranslatePipe,
  AllegatiOrdineComponent,
  InfoAccountComponent,
];
