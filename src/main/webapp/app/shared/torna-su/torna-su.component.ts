import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { IconaComponent } from '../icona/icona.component';

/** Altezza di scorrimento oltre la quale compare il pulsante. */
const SOGLIA_PX = 400;

/**
 * Pulsante "Torna su" di Bootstrap Italia (componente "Back to top"): compare quando la pagina e' scorsa e riporta
 * all'inizio, con il fuoco sul contenuto (per chi usa la tastiera). Senza lo script di Bootstrap Italia: la classe
 * back-to-top-show la mette il componente.
 */
@Component({
  selector: 'app-torna-su',
  imports: [IconaComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:scroll)': 'aggiorna()' },
  template: `
    <button type="button" class="back-to-top shadow" [class.back-to-top-show]="visibile()" data-testid="torna-su"
            [attr.aria-label]="'global.torna-su' | translate" [attr.tabindex]="visibile() ? 0 : -1" (click)="suInizio()">
      <app-icona nome="arrow_upward" classi="icon-light" />
    </button>
  `,
})
export class TornaSuComponent {
  protected readonly visibile = signal(false);

  aggiorna(): void {
    this.visibile.set(window.scrollY > SOGLIA_PX);
  }

  suInizio(): void {
    const ridotto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: ridotto ? 'instant' : 'smooth' });
    document.getElementById('contenuto')?.focus({ preventScroll: true });
  }
}
