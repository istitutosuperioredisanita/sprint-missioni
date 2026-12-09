import { Injectable } from '@angular/core';

/** Prefisso delle chiavi in sessionStorage. */
const PREFISSO = 'ngStorage-';

/**
 * Valori della sessione del browser (account, utente di lavoro, filtri degli elenchi...): ogni valore
 * e' salvato in JSON in sessionStorage con la chiave 'ngStorage-<nome>'.
 * La lettura restituisce sempre lo stesso oggetto (le modifiche fatte sul posto si salvano
 * alla scrittura successiva o all'uscita dalla pagina).
 */
@Injectable({ providedIn: 'root' })
export class SessionStorageService {
  private readonly valori = new Map<string, unknown>();

  constructor() {
    for (let i = 0; i < sessionStorage.length; i++) {
      const chiave = sessionStorage.key(i);
      if (chiave?.startsWith(PREFISSO)) {
        try {
          this.valori.set(chiave.slice(PREFISSO.length), JSON.parse(sessionStorage.getItem(chiave) ?? 'null'));
        } catch {
          // valore non leggibile: ignorato
        }
      }
    }
    window.addEventListener('beforeunload', () => this.valori.forEach((_, chiave) => this.salva(chiave)));
  }

  get<T>(chiave: string): T | undefined {
    return this.valori.get(chiave) as T | undefined;
  }

  set(chiave: string, valore: unknown): void {
    if (valore === undefined) {
      this.remove(chiave);
      return;
    }
    this.valori.set(chiave, valore);
    this.salva(chiave);
  }

  remove(chiave: string): void {
    this.valori.delete(chiave);
    sessionStorage.removeItem(PREFISSO + chiave);
  }

  private salva(chiave: string): void {
    try {
      sessionStorage.setItem(PREFISSO + chiave, JSON.stringify(this.valori.get(chiave)));
    } catch {
      // spazio esaurito o oggetto non serializzabile: il valore resta in memoria
    }
  }
}
