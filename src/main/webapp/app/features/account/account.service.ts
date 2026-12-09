import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Dati dell'utente modificabili dalla pagina Settings (risorsa 'api/current-account'). */
export interface DatiAccount {
  login?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  [altro: string]: unknown;
}

/** Nuovo utente della pagina Register. */
export interface NuovoAccount {
  login: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  langKey?: string | null;
}

/**
 * Chiamate delle pagine dell'account: dati dell'utente, password e registrazione.
 */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);

  /** Account.get() */
  leggi(): Observable<DatiAccount> {
    return this.http.get<DatiAccount>('api/current-account');
  }

  /** Account.save(settingsAccount) */
  salva(account: DatiAccount): Observable<unknown> {
    return this.http.post('api/current-account', account);
  }

  /** Cambio password: la stringa e' inviata come corpo JSON. */
  cambiaPassword(password: string): Observable<unknown> {
    return this.http.post('app/rest/account/change_password', password, {
      headers: new HttpHeaders({ 'Content-Type': 'application/json;charset=utf-8' }),
    });
  }

  /** Register.save(registerAccount) */
  registra(account: NuovoAccount): Observable<unknown> {
    return this.http.post('api/register', account);
  }
}

/** Errore del server con il messaggio testuale di JHipster (es. "login already in use"). */
export function messaggioErrore(err: { status?: number; error?: unknown }, testo: string): boolean {
  return err?.status === 400 && err.error === testo;
}

/**
 * Robustezza della password: punteggio da lunghezza e varieta' dei caratteri, con penalita'.
 */
export function forzaPassword(p: string): number {
  const regex = /[$-/:-?{-~!"^_`[\]]/g;
  const flags = [/[a-z]+/.test(p), /[A-Z]+/.test(p), /[0-9]+/.test(p), regex.test(p)];
  const passed = flags.filter((f) => f).length;
  let force = 2 * p.length + (p.length >= 10 ? 1 : 0);
  force += passed * 10;
  force = p.length <= 6 ? Math.min(force, 10) : force;
  force = passed === 1 ? Math.min(force, 10) : force;
  force = passed === 2 ? Math.min(force, 20) : force;
  force = passed === 3 ? Math.min(force, 40) : force;
  return force;
}

/** Numero di tacche colorate (1-5) e colore, come strength.getColor. */
export function coloreForza(s: number): { idx: number; col: string } {
  const colors = ['#F00', '#F90', '#FF0', '#9F0', '#0F0'];
  const idx = s <= 10 ? 0 : s <= 20 ? 1 : s <= 30 ? 2 : s <= 40 ? 3 : 4;
  return { idx: idx + 1, col: colors[idx] };
}
