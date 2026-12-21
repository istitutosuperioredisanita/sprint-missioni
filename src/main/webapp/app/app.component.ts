import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter } from 'rxjs';

import { AuthService, percorsoCorrente } from './core/auth/auth.service';
import { USER_ROLES } from './core/costanti/costanti';
import { SessioneService } from './core/sessione/sessione.service';
import { StatoAppService } from './core/sessione/stato-app.service';
import { BarWorkingComponent } from './shared/bar-working/bar-working.component';
import { NotificaComponent } from './core/ui/notifica.component';
import { MenuComponent } from './shared/menu/menu.component';
import { PulsanteInCorsoService } from './core/ui/pulsante-in-corso.service';
import { BricioleComponent } from './shared/briciole/briciole.component';
import { TornaSuComponent } from './shared/torna-su/torna-su.component';
import { AssistenteComponent } from './features/assistente/assistente.component';

/**
 * Struttura della pagina (Bootstrap Italia): skiplink, intestazione con il menu, banner in home e sul login,
 * briciole di pane, pagina corrente, piede con i collegamenti, pulsante "torna su", assistente e barra "Operazione in corso".
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NgOptimizedImage, MenuComponent, BarWorkingComponent, NotificaComponent, BricioleComponent, TornaSuComponent, AssistenteComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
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

  /** Indicatore dentro il pulsante premuto mentre l'operazione che ha avviato e' in corso. */
  protected readonly pulsanteInCorso = inject(PulsanteInCorsoService);

  constructor() {
    this.auth.avvia();
    this.pulsanteInCorso.avvia();
    effect(() => {
      const inCorso = this.salvataggio();
      untracked(() => this.pulsanteInCorso.operazione(inCorso));
    });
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
