import { Injectable } from '@angular/core';

/** Token OAuth2 salvato in localStorage con la chiave 'token'. */
interface StoredToken {
  access_token?: string;
  expires_at?: number;
}

/** Risposta di oauth/token. */
export interface RispostaOAuth {
  access_token: string;
  expires_in: number | string;
}

/**
 * Token di accesso dell'utente collegato con utente e password:
 * get/set/remove/expired sul valore in localStorage;
 * getToken() e' usato dall'interceptor HTTP e scarta il token scaduto.
 */
@Injectable({ providedIn: 'root' })
export class AccessTokenService {
  static readonly STORAGE_KEY = 'token';

  /** Token letto la prima volta da localStorage e tenuto in memoria. */
  private token: StoredToken | null = null;

  /** access_token in uso, anche se scaduto; null se non c'e'. */
  get(): string | null {
    if (this.token == null) {
      this.token = this.read();
    }
    if (this.token != null) {
      return this.token.access_token ?? null;
    }
    return null;
  }

  set(oauthResponse: RispostaOAuth): StoredToken {
    this.token = { access_token: oauthResponse.access_token };
    const minuti = parseInt(String(oauthResponse.expires_in), 10) / 60;
    this.token.expires_at = new Date(new Date().getTime() + minuti * 60000).getTime();
    localStorage.setItem(AccessTokenService.STORAGE_KEY, JSON.stringify(this.token));
    return this.token;
  }

  remove(): null {
    this.token = null;
    localStorage.removeItem(AccessTokenService.STORAGE_KEY);
    return null;
  }

  /** True se il token in memoria ha una scadenza gia' passata. */
  expired(): boolean {
    return !!(this.token && this.token.expires_at && this.token.expires_at < new Date().getTime());
  }

  /** Restituisce il token valido, oppure null se assente o scaduto (per l'intestazione Authorization). */
  getToken(): string | null {
    const stored = this.read();
    if (!stored?.access_token || this.isExpired(stored)) {
      return null;
    }
    return stored.access_token;
  }

  isExpired(stored: StoredToken | null = this.read()): boolean {
    return !!stored?.expires_at && stored.expires_at < Date.now();
  }

  private read(): StoredToken | null {
    try {
      const raw = localStorage.getItem(AccessTokenService.STORAGE_KEY);
      return raw ? (JSON.parse(raw) as StoredToken) : null;
    } catch {
      return null;
    }
  }
}
