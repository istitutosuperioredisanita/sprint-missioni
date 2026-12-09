import { Injectable, Signal, WritableSignal, signal } from '@angular/core';

/**
 * Stato globale dell'applicazione: 'authenticated', 'account', 'salvataggio'
 * (barra "Operazione in corso"), 'isUserKeycloak', 'isUserNotKeycloak', 'authenticationError', 'errorMessage',
 * 'isHome', 'isLogin'. Ogni valore e' un signal (per la shell) e si puo' osservare con watch().
 */
@Injectable({ providedIn: 'root' })
export class StatoAppService {
  private readonly segnali = new Map<string, WritableSignal<unknown>>();
  private readonly osservatori = new Map<string, Set<(valore: unknown) => void>>();

  /** Signal del valore: si aggiorna a ogni assegnazione, anche dello stesso oggetto modificato sul posto. */
  valore<T>(nome: string): Signal<T | undefined> {
    return this.segnale(nome) as Signal<T | undefined>;
  }

  get<T>(nome: string): T | undefined {
    return this.segnale(nome)() as T | undefined;
  }

  set(nome: string, valore: unknown): void {
    const precedente = this.segnale(nome)();
    this.segnale(nome).set(valore);
    if (!Object.is(precedente, valore)) {
      this.osservatori.get(nome)?.forEach((osservatore) => osservatore(valore));
    }
  }

  /** Il listener parte subito e poi a ogni cambio. Restituisce la funzione che smette di osservare. */
  watch<T>(nome: string, listener: (valore: T | undefined) => void): () => void {
    const osservatore = listener as (valore: unknown) => void;
    if (!this.osservatori.has(nome)) {
      this.osservatori.set(nome, new Set());
    }
    this.osservatori.get(nome)!.add(osservatore);
    listener(this.get<T>(nome));
    return () => this.osservatori.get(nome)?.delete(osservatore);
  }

  private segnale(nome: string): WritableSignal<unknown> {
    let s = this.segnali.get(nome);
    if (!s) {
      s = signal<unknown>(undefined, { equal: () => false });
      this.segnali.set(nome, s);
    }
    return s;
  }
}
