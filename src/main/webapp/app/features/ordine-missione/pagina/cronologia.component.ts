import { DataItPipe } from '../../../core/date/date-utils.service';
import { ChangeDetectionStrategy, Component, inject, input, signal, TemplateRef, viewChild } from '@angular/core';
import { Dialog } from '@angular/cdk/dialog';

import { FinestraComponent } from '../../../core/ui/finestra.component';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

import { TempoRelativoPipe } from '../../../core/date/date';
import { TooltipDirective } from '../../../shared/tooltip/tooltip.directive';

import { OrdineMissioneService, StoriaOrdine } from './ordine-missione.service';
import { IconaComponent } from '../../../shared/icona/icona.component';

/**
 * Pulsante "Cronologia" con la finestra dei respingimenti dell'ordine
 * (tipo missione 'OR' per l'ordine, 'RI' per il rimborso).
 */
@Component({
  selector: 'app-cronologia-ordine',
  imports: [IconaComponent, FinestraComponent, DataItPipe, TempoRelativoPipe, TooltipDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cronologia.component.html',
  styleUrl: './riquadri-ordine.scss',
})
export class CronologiaOrdineComponent {
  private readonly servizio = inject(OrdineMissioneService);
  private readonly dialog = inject(Dialog);
  private readonly translate = inject(TranslateService);
  /** Lingua dell'interfaccia, per le date relative. */
  protected readonly lingua = toSignal(this.translate.onLangChange.pipe(map((e) => e.lang)), {
    initialValue: this.translate.getCurrentLang() ?? 'it',
  });

  readonly idMissione = input<number | undefined>();
  /** 'OR' ordine di missione, 'RI' rimborso. */
  readonly tipoMissione = input<'OR' | 'RI'>('OR');
  private readonly finestra = viewChild.required<TemplateRef<unknown>>('finestra');
  readonly storie = signal<StoriaOrdine[] | null>(null);

  apri(): void {
    const id = this.idMissione();
    if (!id) return;
    this.servizio.cronologia(id, this.tipoMissione()).subscribe((dati) => {
      this.storie.set(dati);
      this.dialog.open(this.finestra(), { width: 'min(860px, 95vw)', panelClass: 'finestra-pannello' });
    });
  }
}
