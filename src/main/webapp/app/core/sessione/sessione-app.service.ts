import { Injectable, inject } from '@angular/core';

import { AccessTokenService } from '../auth/access-token.service';
import { AuthService } from '../auth/auth.service';
import { EventiAuthService } from '../auth/eventi-auth.service';
import { USER_ROLES } from '../costanti/costanti';
import { AccountUtente } from '../modelli/modelli';
import { ParametriRottaService } from '../routing/rotte';
import { SessionStorageService } from './session-storage.service';
import { StatoAppService } from './stato-app.service';

/** Sessione dell'utente e stato globale usati dalle pagine. */
@Injectable({ providedIn: 'root' })
export class SessioneAppService {
  private readonly stato = inject(StatoAppService);
  private readonly storage = inject(SessionStorageService);
  private readonly auth = inject(AuthService);
  private readonly eventi = inject(EventiAuthService);
  private readonly accessToken = inject(AccessTokenService);
  private readonly parametri = inject(ParametriRottaService);

  /** Account dell'utente collegato, o undefined prima del login. */
  account(): AccountUtente | undefined {
    return this.storage.get<AccountUtente>('account') ?? undefined;
  }

  /** True se l'utente ha il ruolo ROLE_ADMIN. */
  isAdmin(): boolean {
    return this.auth.isAuthorized(USER_ROLES.admin);
  }

  /** Valore dello stato globale (es. 'errorMessage', 'authenticated'). */
  rootValue<T>(name: string): T | undefined {
    return this.stato.get<T>(name);
  }

  /** Notifica un evento di autenticazione (es. 'event:auth-loginRequired'). */
  broadcast(event: string, data?: unknown): void {
    this.eventi.broadcast(event, data);
  }

  /** Chiude l'accesso con utente e password: il backend cancella il cookie con il token. */
  removeToken(): void {
    // con Keycloak non c'e' un accesso con password: nessuna chiamata (la sessione e' quella del SSO)
    this.accessToken.remove(this.accessToken.attivo());
  }

  /** Imposta un valore dello stato globale (es. 'salvataggio' per la barra "Operazione in corso"). */
  setRootValue(name: string, value: unknown): void {
    this.stato.set(name, value);
  }

  /** Valore salvato nella sessione del browser (sessionStorage, chiavi 'ngStorage-<nome>'). */
  storageGet<T>(key: string): T | undefined {
    return this.storage.get<T>(key);
  }

  storageSet(key: string, value: unknown): void {
    this.storage.set(key, value);
  }

  storageRemove(key: string): void {
    this.storage.remove(key);
  }

  /** Parametri della rotta corrente (es. idMissione, validazione) e della query. */
  routeParams(): Record<string, string | undefined> {
    return this.parametri.correnti();
  }

  /** Osserva un valore dello stato globale: il listener parte subito e a ogni cambio. Restituisce la funzione che smette di osservare. */
  watch<T>(name: string, listener: (value: T | undefined) => void): () => void {
    return this.stato.watch<T>(name, listener);
  }
}
