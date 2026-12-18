import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, ViewEncapsulation, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { NgOptimizedImage } from '@angular/common';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { NavigationEnd, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, map } from 'rxjs';

import { percorsoCorrente } from '../../core/auth/auth.service';
import { LinguaService } from '../../core/i18n/lingua.service';
import { IconaComponent } from '../icona/icona.component';

const flag = (valore: unknown) => !!valore;

/**
 * Intestazione di Bootstrap Italia con il menu dell'applicazione, amministrazione e lingua.
 * Le condizioni sulle voci arrivano dalla shell (app.component.ts): utente autenticato, isAuthorizedApp(),
 * isAuthorized(ROLE_ADMIN), account.abilitatoRendereDefinitivo e isUserNotKeycloak.
 * Il menu SSO (create-cnr-sso-menu.js, AuthService) aggiunge i suoi pulsanti a '#navbar-collapse > ul' (barra di navigazione).
 */
@Component({
  selector: 'app-menu',
  imports: [IconaComponent, NgOptimizedImage, CdkMenu, CdkMenuItem, CdkMenuTrigger, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // i pannelli dei menu sono nell'overlay, fuori dal componente: gli stili non sono incapsulati
  encapsulation: ViewEncapsulation.None,
  // Esc chiude il pannello laterale del menu (finestra piu' stretta di 992px)
  host: { '(document:keydown.escape)': 'chiudi()' },
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.scss',
})
export class MenuComponent implements OnInit {
  private readonly servizioLingua = inject(LinguaService);
  private readonly destroyRef = inject(DestroyRef);

  /** utente autenticato ('authenticated') */
  readonly autenticato = input(false, { transform: flag });
  /** isAuthorizedApp(): utente con sessione e ruoli nell'applicazione */
  readonly autorizzato = input(false, { transform: flag });
  /** isAuthorized(userRoles.admin) */
  readonly admin = input(false, { transform: flag });
  /** account.abilitatoRendereDefinitivo */
  readonly definitivo = input(false, { transform: flag });
  /** isUserNotKeycloak: il pulsante Esci c'e' solo con il login locale */
  readonly locale = input(false, { transform: flag });

  /** Pannelli sotto il pulsante: allineati a sinistra (barra) o a destra (lingua, fascia slim). */
  readonly posizioneSinistra: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
  ];
  readonly posizioneDestra: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top' },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom' },
  ];

  /** Sotto 992px le voci sono in un pannello laterale che si apre con il pulsante a tre righe. */
  readonly aperto = signal(false);
  /** Percorso della pagina corrente: la voce corrispondente e' evidenziata (aria-current="page"). */
  readonly attiva = toSignal(
    inject(Router).events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => percorsoCorrente() || '/'),
    ),
    { initialValue: percorsoCorrente() || '/' },
  );
  readonly lingua = signal<string | undefined>(undefined);
  readonly lingue = signal<{ chiave: string; nome: string }[]>([]);

  readonly mostraAnagrafiche = computed(() => this.autenticato() && this.autorizzato());
  readonly mostraAdmin = computed(() => this.autenticato() && this.admin());
  readonly mostraEsci = computed(() => this.autenticato() && this.autorizzato() && this.locale());

  ngOnInit(): void {
    this.lingue.set(Object.entries(this.servizioLingua.lingue()).map(([chiave, nome]) => ({ chiave, nome })));
    const smetti = this.servizioLingua.osserva((lingua) => this.lingua.set(lingua));
    this.destroyRef.onDestroy(smetti);
  }

  cambiaLingua(chiave: string): void {
    this.servizioLingua.usa(chiave);
  }

  chiudi(): void {
    this.aperto.set(false);
  }
}
