import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { IconaComponent } from '../../shared/icona/icona.component';
import { FiltroAttivo } from './elenco-base';

/**
 * Chip dei filtri usati nell'ultima ricerca, sopra i risultati (chip di Bootstrap Italia). La X di un chip toglie il
 * filtro e rifa' la ricerca; il focus torna sull'elenco dei filtri, cosi' chi usa la tastiera non lo perde.
 */
@Component({
  selector: 'app-filtri-attivi',
  imports: [IconaComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (filtri().length) {
      <div class="filtri-attivi" data-testid="filtri-attivi">
        <span class="filtri-attivi__titolo" tabindex="-1">{{ 'elenchi.filtri-attivi' | translate }}:</span>
        <ul class="filtri-attivi__elenco">
          @for (f of filtri(); track f.campo) {
            <li class="chip chip-simple filtri-attivi__chip" [attr.data-filtro]="f.campo" animate.enter="entra-scala" animate.leave="esce-scala">
              <span class="chip-label">
                {{ f.etichetta }}@if (f.valore) {: <b>{{ f.valore }}</b>}
              </span>
              <button type="button" (click)="togli(f)" [attr.aria-label]="'elenchi.rimuovi-filtro' | translate: { filtro: f.etichetta }">
                <app-icona nome="close" />
              </button>
            </li>
          }
        </ul>
      </div>
    }
  `,
  styleUrl: './filtri-attivi.component.scss',
})
export class FiltriAttiviComponent {
  readonly filtri = input<FiltroAttivo[]>([]);
  readonly rimuovi = output<FiltroAttivo>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected togli(filtro: FiltroAttivo): void {
    this.rimuovi.emit(filtro);
    this.host.querySelector<HTMLElement>('.filtri-attivi__titolo')?.focus();
  }
}
