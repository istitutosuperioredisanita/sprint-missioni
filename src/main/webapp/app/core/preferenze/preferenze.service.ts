import { Injectable } from '@angular/core';

/** Chiave in localStorage con tutte le preferenze dell'utente. */
const CHIAVE = 'missioni.preferenze';

/**
 * Preferenze di visualizzazione dell'utente (righe per pagina, ordinamento delle tabelle), salvate nel browser
 * (localStorage): restano anche chiudendo il browser e valgono per tutte le schede. Niente dati personali.
 * Se il browser non permette di salvare (es. navigazione privata con lo spazio pieno) si usano i valori predefiniti.
 */
@Injectable({ providedIn: 'root' })
export class PreferenzeService {
  leggi<T>(nome: string): T | undefined {
    return this.tutte()[nome] as T | undefined;
  }

  salva(nome: string, valore: unknown): void {
    const tutte = this.tutte();
    if (valore === undefined || valore === null) delete tutte[nome];
    else tutte[nome] = valore;
    try {
      localStorage.setItem(CHIAVE, JSON.stringify(tutte));
    } catch {
      // spazio esaurito o archivio non disponibile: la preferenza vale solo finche' resta aperta la pagina
    }
  }

  private tutte(): Record<string, unknown> {
    try {
      const testo = localStorage.getItem(CHIAVE);
      const valore: unknown = testo ? JSON.parse(testo) : {};
      return valore && typeof valore === 'object' && !Array.isArray(valore) ? (valore as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
}
