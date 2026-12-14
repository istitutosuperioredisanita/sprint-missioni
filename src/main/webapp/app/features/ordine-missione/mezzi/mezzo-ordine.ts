import { DataItPipe } from '../../../core/date/date-utils.service';
import { FormField } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslatePipe } from '@ngx-translate/core';

import { IconaComponent } from '../../../shared/icona/icona.component';
import { AllegatiOrdineComponent } from '../../../shared/allegati-ordine/allegati-ordine.component';
import { InfoAccountComponent } from '../../../shared/info-account/info-account.component';
import { SpuntaComponent } from '../../../shared/spunta/spunta.component';

export { MezzoOrdineBase } from './mezzo-ordine-base';

export const MEZZO_IMPORTS = [
  FormField,
  DataItPipe,
  SpuntaComponent,
  MatFormFieldModule,
  IconaComponent,
  MatInputModule,
  MatSelectModule,
  MatTooltipModule,
  TranslatePipe,
  AllegatiOrdineComponent,
  InfoAccountComponent,
];
