import { ChangeDetectionStrategy, Component } from '@angular/core';

import { CONFIG_MEZZI } from './mezzo-config';
import { MEZZO_IMPORTS, MezzoOrdineBase } from './mezzo-ordine';

/** Rotta '#/ordine-missione/autoNoleggio/:idOrdineMissione/:validazione?'. */
@Component({
  selector: 'app-auto-noleggio-ordine',
  imports: MEZZO_IMPORTS,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mezzo-ordine.component.html',
  styleUrls: ['../../../shared/elenco/sezione.scss', './mezzo-ordine.scss'],
})
export class AutoNoleggioOrdineComponent extends MezzoOrdineBase {
  readonly config = CONFIG_MEZZI.autoNoleggio;
}
