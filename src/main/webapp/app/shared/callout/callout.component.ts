import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { IconaComponent } from '../icona/icona.component';

/** Varianti del callout di Bootstrap Italia. */
export type TipoCallout = 'note' | 'success' | 'warning' | 'danger' | 'important';

const ICONE: Record<TipoCallout, string> = {
  note: 'info',
  success: 'check_circle',
  warning: 'warning',
  danger: 'report',
  important: 'priority_high',
};

/**
 * Callout di Bootstrap Italia: riquadro con un titolo e un'icona per avvisi e note da leggere (messaggio
 * dell'amministratore, motivo del respingimento). Il contenuto si passa dentro il tag.
 */
@Component({
  selector: 'app-callout',
  imports: [IconaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'callout', '[class]': 'classe()' },
  template: `
    <div class="callout-inner">
      <div class="callout-title">
        <app-icona [nome]="icona()" />
        <span class="text">{{ titolo() }}</span>
      </div>
      <div class="callout-corpo"><ng-content /></div>
    </div>
  `,
})
export class CalloutComponent {
  readonly tipo = input<TipoCallout>('note');
  readonly titolo = input.required<string>();
  protected readonly classe = computed(() => `callout ${this.tipo()}`);
  protected readonly icona = computed(() => ICONE[this.tipo()]);
}
