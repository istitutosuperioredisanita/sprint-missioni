import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, ViewEncapsulation, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

import { LinguaService } from '../../core/i18n/lingua.service';

const flag = (valore: unknown) => !!valore;

/**
 * Barra superiore con il menu dell'applicazione, amministrazione e lingua.
 * Le condizioni sulle voci arrivano dalla shell (app.component.ts): utente autenticato, isAuthorizedApp(),
 * isAuthorized(ROLE_ADMIN), account.abilitatoRendereDefinitivo e isUserNotKeycloak.
 * Il menu SSO (create-cnr-sso-menu.js, AuthService) aggiunge i suoi pulsanti a
 * '#navbar-collapse > ul' o, su schermi piccoli, a '.sso-cnr-menu': i due elementi restano.
 */
@Component({
  selector: 'app-menu',
  imports: [MatIconModule, MatButtonModule, MatMenuModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // i pannelli dei menu sono nell'overlay, fuori dal componente: gli stili non sono incapsulati
  encapsulation: ViewEncapsulation.None,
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

  /** Su schermi piccoli le voci si aprono con il pulsante a tre righe. */
  readonly aperto = signal(false);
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
