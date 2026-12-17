import { computed, inject, Injectable, signal } from '@angular/core';
import { CanDeactivateFn, NavigationEnd, Router } from '@angular/router';
import { filter, tap } from 'rxjs';
import { TranslateService } from '@ngx-translate/core';

import { UiService } from '../ui/ui.service';

/** Chiave nello stato della cronologia con la posizione della voce (numerata alla fine di ogni navigazione). */
const POSIZIONE = 'posizioneMissioni';

function posizioneDi(stato: unknown): number | undefined {
  const v = (stato as Record<string, unknown> | null)?.[POSIZIONE];
  return typeof v === 'number' ? v : undefined;
}

/**
 * Modifiche dell'utente nella pagina aperta. Le segnano la direttiva appTracciaModifiche (campi scritti o scelti,
 * dipendente, mandato, file scelti) e i componenti che cambiano dati senza un campo della pagina (allegati caricati o
 * eliminati, anche da una finestra). Le azzerano le pagine dopo il salvataggio, l'invio o l'eliminazione.
 */
@Injectable({ providedIn: 'root' })
export class ModificheService {
  /** Direttive appTracciaModifiche presenti: senza una pagina che le segue le modifiche non si contano. */
  private readonly pagine = signal(0);
  private readonly _modificato = signal(false);
  readonly modificato = computed(() => this._modificato() && this.pagine() > 0);
  /** Posizione nella cronologia della pagina aperta. */
  private posizione = 0;

  constructor() {
    // ogni voce della cronologia riceve la sua posizione: tornando indietro si ritrova quella gia' data, una voce
    // nuova (link #/..., location.hash) ha la successiva. Serve alla guardia per capire se si torna indietro.
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => {
        const nota = posizioneDi(history.state);
        this.posizione = nota ?? this.posizione + 1;
        if (nota === undefined) history.replaceState({ ...(history.state as object | null), [POSIZIONE]: this.posizione }, '');
      });
  }

  /** Il browser e' gia' passato a una voce precedente della cronologia (tasto indietro, "Chiudi"). */
  tornaIndietro(): boolean {
    const destinazione = posizioneDi(history.state);
    return destinazione !== undefined && destinazione < this.posizione;
  }

  /** L'utente ha cambiato qualcosa nella pagina. */
  segna(): void {
    if (this.pagine() > 0) this._modificato.set(true);
  }

  /** Dati salvati, inviati o eliminati: uscendo non c'e' piu' niente da chiedere. */
  salvate(): void {
    this._modificato.set(false);
  }

  registra(): void {
    this.pagine.update((n) => n + 1);
  }

  /** La pagina si chiude: le sue modifiche non valgono per la pagina successiva. */
  rilascia(): void {
    this.pagine.update((n) => Math.max(0, n - 1));
    // la pagina nuova (creata prima o dopo la chiusura di questa) non ha ancora modifiche dell'utente
    this._modificato.set(false);
  }
}

/**
 * Uscita da una pagina con modifiche non salvate: chiede conferma prima di cambiare pagina ("Esci senza salvare" o
 * "Resta sulla pagina"). Vale per tutte le rotte (rotta() in rotte.ts).
 */
export const confermaUscita: CanDeactivateFn<unknown> = () => {
  const modifiche = inject(ModificheService);
  if (!modifiche.modificato()) return true;
  const t = inject(TranslateService);
  // "Chiudi" (history.back) o tasto indietro del browser: il browser e' gia' sulla voce precedente della cronologia
  const indietro = inject(Router).currentNavigation()?.trigger === 'popstate' && modifiche.tornaIndietro();
  const precedente = location.href;
  const statoPrecedente: unknown = history.state;
  return inject(UiService)
    .chiedi(t.instant('modifiche-non-salvate.messaggio') as string, {
      conferma: t.instant('modifiche-non-salvate.esci') as string,
      annulla: t.instant('modifiche-non-salvate.resta') as string,
    })
    .pipe(
      tap((esci) => {
        if (esci || !indietro) return;
        // "Resta sulla pagina": annullando, il router scrive l'indirizzo di questa pagina sulla voce precedente.
        // La si rimette com'era e si torna avanti sulla voce di questa pagina, cosi' un "Chiudi" successivo
        // torna alla pagina giusta e non due pagine indietro (per esempio al login).
        setTimeout(() => {
          history.replaceState(statoPrecedente, '', precedente);
          history.forward();
        });
      }),
    );
};
