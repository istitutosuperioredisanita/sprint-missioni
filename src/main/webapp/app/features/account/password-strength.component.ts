import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { coloreForza, forzaPassword } from './account.service';

/** Barra di robustezza della password: nascosta finche' la password e' vuota. */
@Component({
  selector: 'app-password-strength',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (password()) {
      <div class="forza" data-testid="forza-password" [attr.data-tacche]="colore().idx">
        <small>{{ 'global.messages.validate.newpassword.strength' | translate }}</small>
        <ul>
          @for (i of tacche; track i) {
            <li [style.background]="i < colore().idx ? colore().col : '#DDD'"></li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    .forza { display: flex; align-items: center; gap: 8px; margin: -4px 0 12px; }
    .forza small { color: var(--mat-sys-on-surface-variant, #44474e); }
    ul { display: flex; gap: 4px; list-style: none; margin: 0; padding: 0; }
    li { width: 28px; height: 6px; border-radius: 3px; }
  `,
})
export class PasswordStrengthComponent {
  readonly password = input<string | null | undefined>('');
  readonly tacche = [0, 1, 2, 3, 4];
  readonly colore = computed(() => coloreForza(forzaPassword(this.password() ?? '')));
}
