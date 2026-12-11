import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { RICHIESTA_AUTH } from './auth-module.interceptor';

/** Dato salvato in localStorage per l'accesso con utente e password: solo la scadenza, mai il token. */
interface AccessoSalvato {
  expires_at?: number;
}

/** Risposta di oauth/token. */
export interface RispostaOAuth {
  access_token?: string;
  expires_in: number | string;
}

/**
 * Accesso con utente e password. Il token JWT sta in un cookie HttpOnly che il backend imposta su oauth/token
 * (TokenCookie): JavaScript non lo legge e non lo salva, quindi uno script iniettato non puo' rubarlo, e il browser lo
 * manda da solo a ogni chiamata, anche nelle schede nuove aperte dai link delle email e nei link di stampa e download.
 *
 * Qui resta solo la scadenza (localStorage 'accesso'), per sapere senza chiamare il server se l'accesso con password e'
 * attivo e quando chiedere di rifarlo. Il logout chiede al backend di cancellare il cookie (POST api/logout).
 */
@Injectable({ providedIn: 'root' })
export class AccessTokenService {
  static readonly STORAGE_KEY = 'accesso';
  /** Chiave della versione precedente, che conteneva il token in chiaro: va cancellata. */
  static readonly CHIAVE_VECCHIA = 'token';

  private readonly http = inject(HttpClient);

  /** Accesso letto la prima volta da localStorage e tenuto in memoria. */
  private accesso: AccessoSalvato | null = null;

  constructor() {
    // il token in chiaro lasciato dalla versione precedente non serve piu' (vale solo il cookie): si cancella
    localStorage.removeItem(AccessTokenService.CHIAVE_VECCHIA);
  }

  /** True se c'e' un accesso con utente e password, anche se scaduto. */
  attivo(): boolean {
    if (this.accesso == null) {
      this.accesso = this.read();
    }
    return this.accesso != null;
  }

  /** Registra l'accesso appena fatto: salva solo la scadenza (il token e' nel cookie HttpOnly). */
  set(oauthResponse: RispostaOAuth): AccessoSalvato {
    const secondi = parseInt(String(oauthResponse.expires_in), 10);
    this.accesso = { expires_at: Date.now() + secondi * 1000 };
    localStorage.setItem(AccessTokenService.STORAGE_KEY, JSON.stringify(this.accesso));
    return this.accesso;
  }

  /** Dimentica l'accesso; con conServer il backend cancella anche il cookie con il token. */
  remove(conServer = true): null {
    this.accesso = null;
    localStorage.removeItem(AccessTokenService.STORAGE_KEY);
    if (conServer) {
      this.http
        .post('api/logout', null, { context: new HttpContext().set(RICHIESTA_AUTH, true) })
        .subscribe({ error: () => undefined });
    }
    return null;
  }

  /** True se l'accesso in memoria ha una scadenza gia' passata. */
  expired(): boolean {
    return !!(this.accesso && this.accesso.expires_at && this.accesso.expires_at < Date.now());
  }

  private read(): AccessoSalvato | null {
    try {
      const raw = localStorage.getItem(AccessTokenService.STORAGE_KEY);
      return raw ? (JSON.parse(raw) as AccessoSalvato) : null;
    } catch {
      return null;
    }
  }
}
