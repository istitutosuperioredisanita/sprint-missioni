import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';

import { TonoStato } from './stato-documento';

/** Chip Material (sola lettura) con icona e colore dello stato di un documento. */
@Component({
  selector: 'app-stato-chip',
  imports: [MatChipsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': "'stato-chip stato-chip--' + tono()" },
  template: `
    <mat-chip disableRipple>
      <mat-icon matChipAvatar aria-hidden="true">{{ icona() }}</mat-icon>
      @if (etichetta()) {
        <span class="cdk-visually-hidden">{{ etichetta() }}: </span>
      }
      @if (html()) {
        <span [innerHTML]="testo()"></span>
      } @else {
        {{ testo() }}
      }
    </mat-chip>
  `,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
      max-width: 100%;
      --mat-chip-container-shape-radius: 8px;
      --mat-chip-outline-width: 1px;
      --mat-chip-label-text-size: 13px;
      --mat-chip-label-text-weight: 500;
    }
    mat-chip {
      max-width: 100%;
    }
    :host(.stato-chip--confermato) {
      --mat-chip-elevated-container-color: var(--mat-sys-secondary-container, #d6e3ff);
      --mat-chip-label-text-color: var(--mat-sys-on-secondary-container, #0f1c2e);
      --mat-chip-with-icon-icon-color: var(--mat-sys-on-secondary-container, #0f1c2e);
      --mat-chip-outline-color: transparent;
    }
    :host(.stato-chip--attesa) {
      --mat-chip-elevated-container-color: #ffeeb8;
      --mat-chip-label-text-color: #4a3500;
      --mat-chip-with-icon-icon-color: #6b4d00;
      --mat-chip-outline-color: transparent;
    }
    :host(.stato-chip--ok) {
      --mat-chip-elevated-container-color: #cdeccf;
      --mat-chip-label-text-color: #0b3d16;
      --mat-chip-with-icon-icon-color: #1b5e20;
      --mat-chip-outline-color: transparent;
    }
    :host(.stato-chip--errore) {
      --mat-chip-elevated-container-color: var(--mat-sys-error-container, #ffdad6);
      --mat-chip-label-text-color: var(--mat-sys-on-error-container, #410002);
      --mat-chip-with-icon-icon-color: var(--mat-sys-error, #ba1a1a);
      --mat-chip-outline-color: transparent;
    }
    :host(.stato-chip--neutro) {
      --mat-chip-elevated-container-color: var(--mat-sys-surface-container-high, #e7e8ee);
      --mat-chip-label-text-color: var(--mat-sys-on-surface, #1a1c20);
      --mat-chip-with-icon-icon-color: var(--mat-sys-on-surface-variant, #44474e);
      --mat-chip-outline-color: transparent;
    }
  `,
})
export class StatoChipComponent {
  readonly testo = input<string | null | undefined>('');
  readonly tono = input<TonoStato>('neutro');
  readonly icona = input('radio_button_unchecked');
  /** Etichetta letta solo dai lettori di schermo prima del testo (es. "Stato"). */
  readonly etichetta = input<string | null>(null);
  /** Il testo e' una traduzione con HTML (sanitizzato da Angular). */
  readonly html = input(false);
}
