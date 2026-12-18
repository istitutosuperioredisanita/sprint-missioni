import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter } from 'rxjs';

import { percorsoCorrente } from '../../core/auth/auth.service';
import { TitoloPaginaService } from '../../core/ui/titolo-pagina.service';
import { senzaBriciole, vociIntermedie } from './briciole';

/**
 * Briciole di pane di Bootstrap Italia (componente "Breadcrumb"): Home / elenco / documento / pagina corrente.
 * L'ultima voce e' il titolo che la pagina mostra (TitoloPaginaService), con aria-current="page".
 */
@Component({
  selector: 'app-briciole',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visibile()) {
      <nav class="breadcrumb-container briciole" [attr.aria-label]="'global.briciole' | translate" data-testid="briciole">
        <ol class="breadcrumb">
          <li class="breadcrumb-item">
            <a href="#/">{{ 'global.menu.home' | translate }}</a><span class="separator">/</span>
          </li>
          @for (voce of intermedie(); track voce.link) {
            <li class="breadcrumb-item">
              <a [href]="voce.link">{{ voce.chiave | translate }}</a><span class="separator">/</span>
            </li>
          }
          <li class="breadcrumb-item active" aria-current="page">{{ titolo.pagina() }}</li>
        </ol>
      </nav>
    }
  `,
})
export class BricioleComponent {
  protected readonly titolo = inject(TitoloPaginaService);
  private readonly percorso = signal(percorsoCorrente());

  protected readonly intermedie = computed(() => vociIntermedie(this.percorso()));
  protected readonly visibile = computed(() => !senzaBriciole(this.percorso()) && !!this.titolo.pagina());

  constructor() {
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.percorso.set(percorsoCorrente()));
  }
}
