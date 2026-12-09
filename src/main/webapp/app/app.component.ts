import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter } from 'rxjs';

import { AuthService, percorsoCorrente } from './core/auth/auth.service';
import { USER_ROLES } from './core/costanti/costanti';
import { SessioneService } from './core/sessione/sessione.service';
import { StatoAppService } from './core/sessione/stato-app.service';
import { BarWorkingComponent } from './shared/bar-working/bar-working.component';
import { MenuComponent } from './shared/menu/menu.component';

/**
 * Struttura della pagina: menu, banner in home e sul login, pagina corrente,
 * piede e barra "Operazione in corso". 
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, MenuComponent, BarWorkingComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="salta-contenuto" (click)="vaiAlContenuto()">{{ 'global.salta-contenuto' | translate }}</button>
    <div class="development" aria-hidden="true"></div>
    <app-menu [autenticato]="autenticato()" [autorizzato]="autorizzato()" [admin]="admin()" [definitivo]="definitivo()" [locale]="locale()" />

    <!-- banner dell'applicazione: in home e sopra il login -->
    @if (banner()) {
      <div class="container iss-banner">
        <div class="iss-banner__cornice">
          <img src="../images/missioniISS.png" class="img-responsive" alt="Missioni ISS - Piattaforma per la gestione delle trasferte" />
        </div>
      </div>
    }

    <div class="container">
      <main class="well vista" id="contenuto" tabindex="-1">
        <router-outlet />
      </main>

      <div class="container footer">
        <span class="text-muted">copyright ©2023 Istituto Superiore di Sanità</span>
      </div>
    </div>
    <app-bar-working [salvataggio]="salvataggio()" />
  `,
  styles: ':host { display: contents; }',
})
export class AppComponent {
  private readonly stato = inject(StatoAppService);
  private readonly auth = inject(AuthService);
  private readonly session = inject(SessioneService);

  /** Link "Salta al contenuto": porta il fuoco sulla pagina corrente, saltando il menu. */
  vaiAlContenuto(): void {
    document.getElementById('contenuto')?.focus();
  }

  /** Le funzioni sull'utente si ricalcolano quando la sessione o l'account cambiano. */
  private readonly sessione = computed(
    () => {
      void this.session.versione;
      void this.stato.valore('account')();
      return this.session;
    },
    { equal: () => false },
  );

  readonly autenticato = computed(() => !!this.stato.valore('authenticated')());
  readonly autorizzato = computed(() => (this.sessione(), this.auth.isAuthorizedApp()));
  readonly admin = computed(() => (this.sessione(), this.auth.isAuthorized(USER_ROLES.admin)));
  readonly definitivo = computed(() => !!this.stato.valore<{ abilitatoRendereDefinitivo?: boolean } | null>('account')()?.abilitatoRendereDefinitivo);
  readonly salvataggio = computed(() => !!this.stato.valore('salvataggio')());
  readonly banner = computed(() => !!this.stato.valore('isHome')() || !!this.stato.valore('isLogin')());
  readonly locale = computed(() => !!this.stato.valore('isUserNotKeycloak')());

  constructor() {
    this.auth.avvia();
    // il banner con il logo si mostra in home e sopra la form di login
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => {
        const path = percorsoCorrente();
        this.stato.set('isHome', path === '/' || path === '');
        this.stato.set('isLogin', path === '/login');
      });
  }
}
