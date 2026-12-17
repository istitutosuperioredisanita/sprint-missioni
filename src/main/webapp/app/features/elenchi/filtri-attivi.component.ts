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
            <li class="chip chip-simple filtri-attivi__chip" [attr.data-filtro]="f.campo">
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
  styles: `
    .filtri-attivi {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      margin: 0 0 12px;
    }
    .filtri-attivi__titolo {
      font-size: 0.875rem;
      font-weight: 600;
      color: #5d7083;
    }
    .filtri-attivi__elenco {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .filtri-attivi__chip.chip {
      height: auto;
      min-height: 32px;
      margin: 0;
      padding: 2px 4px 2px 14px;
      border-color: #0066cc;
      border-radius: 16px;
      background: #f2f7fc;
    }
    .filtri-attivi__chip .chip-label {
      height: auto;
      transform: none;
      font-size: 14px;
      line-height: 20px;
      color: #1a1c20;
    }
    .filtri-attivi__chip button {
      display: inline-flex;
      margin-left: 6px;
      padding: 4px;
      border: 0;
      border-radius: 50%;
      background: none;
      color: #0066cc;
    }
    .filtri-attivi__chip button:hover {
      background: #e6f2ff;
    }
  `,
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
