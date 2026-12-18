import { computed, inject, Injectable, Injector, signal } from '@angular/core';
import { CanDeactivateFn, NavigationEnd, Router } from '@angular/router';
import { filter, Observable, tap } from 'rxjs';
import { TranslateService } from '@ngx-translate/core';

import { UiService } from '../ui/ui.service';

/** Chiave nello stato della cronologia con la posizione della voce (numerata alla fine di ogni navigazione). */
const POSIZIONE = 'posizioneMissioni';

function posizioneDi(stato: unknown): number | undefined {
  const v = (stato as Record<string, unknown> | null)?.[POSIZIONE];
  return typeof v === 'number' ? v : undefined;
}

/** Uscita chiesta con il pulsante "Chiudi" della pagina: solo questa uscita chiede conferma. */
let chiusuraRichiesta = false;

/**
 * Pulsante "Chiudi" di una pagina (tornaIndietro, StatoElencoService.chiudiDocumento): la navigazione che segue chiede
 * conferma se ci sono modifiche non salvate. Le altre uscite (menu, link, pulsanti che aprono mezzi o dettagli di
 * spesa, tasto indietro del browser) non chiedono nulla.
 */
export function richiediChiusura(): void {
  chiusuraRichiesta = true;
}

let routerApp: Router | null = null;
let modificheApp: ModificheService | null = null;

/**
 * "Chiudi" senza una pagina precedente dell'applicazione: si va alla home. La conferma si chiede prima di cambiare
 * indirizzo, cosi' con "Resta sulla pagina" la cronologia resta com'era.
 */
export function chiudiVersoHome(): void {
  const router = routerApp;
  const modifiche = modificheApp;
  if (!router || !modifiche) {
    richiediChiusura();
    location.hash = '#/';
    return;
  }
  if (!modifiche.controlla()) {
    void router.navigateByUrl('/');
    return;
  }
  modifiche.chiediUscita().subscribe((esci) => {
    if (esci) void router.navigateByUrl('/');
  });
}

/** Campi di cui si confronta il valore: caselle di testo, aree di testo, select (non i file). */
type Campo = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function campo(el: EventTarget | null): Campo | null {
  if (el instanceof HTMLInputElement) return el.type === 'file' ? null : el;
  return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ? el : null;
}

function valoreDi(el: Campo): string {
  if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return String(el.checked);
  if (el instanceof HTMLSelectElement && el.multiple) return [...el.selectedOptions].map((o) => o.value).join('\n');
  return el.value;
}

/**
 * Modifiche dell'utente nella pagina aperta. Conta solo cio' che cambia davvero:
 * - campi (direttiva appTracciaModifiche): il valore di ogni campo si ricorda quando l'utente lo raggiunge, prima di
 *   cambiarlo; la pagina e' modificata finche' almeno un campo ha un valore diverso da quello di partenza. Scrivere e
 *   poi cancellare, spuntare e togliere la spunta, scegliere di nuovo la stessa voce non contano;
 * - azioni che cambiano dati senza un campo della pagina (allegati caricati o eliminati, file scelti, mandato):
 *   segna() le conta sempre;
 * - le parti che si salvano subito sul server (data-salvato-subito: spostamenti e allegati delle autorizzazioni
 *   aggiuntive) non contano: "Chiudi" esce senza domande.
 * Le pagine azzerano tutto dopo il salvataggio, l'invio o l'eliminazione.
 */
/** L'elemento sta in una parte che si salva subito sul server (attributo data-salvato-subito). */
function salvatoSubito(el: EventTarget | null): boolean {
  return el instanceof Element && el.closest('[data-salvato-subito]') !== null;
}

@Injectable({ providedIn: 'root' })
export class ModificheService {
  /** Direttive appTracciaModifiche presenti: senza una pagina che le segue le modifiche non si contano. */
  private readonly pagine = signal(0);
  private readonly _modificato = signal(false);
  /** Valore di partenza dei campi toccati dall'utente. */
  private readonly iniziali = new Map<Campo, string>();
  /** Azioni fatte (segna()), che contano sempre. */
  private azioni = false;
  readonly modificato = computed(() => this._modificato() && this.pagine() > 0);
  /** Posizione nella cronologia della pagina aperta. */
  private posizione = 0;
  /** UiService e traduzioni si prendono quando servono (la finestra di conferma), non alla creazione. */
  private readonly injector = inject(Injector);

  constructor() {
    // ogni voce della cronologia riceve la sua posizione: tornando indietro si ritrova quella gia' data, una voce
    // nuova (link #/..., location.hash) ha la successiva. Serve alla guardia per capire se si torna indietro.
    const router = inject(Router);
    routerApp = router;
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- usato da chiudiVersoHome, fuori dall'iniezione
    modificheApp = this;
    router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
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

  /** L'utente ha fatto un'azione che cambia i dati (allegato caricato o eliminato, ...). */
  segna(): void {
    if (this.pagine() === 0) return;
    this.azioni = true;
    this._modificato.set(true);
  }

  /** Un campo riceve il fuoco: se ne ricorda il valore di partenza, prima che l'utente lo cambi. */
  ricorda(el: EventTarget | null): void {
    if (salvatoSubito(el)) return;
    const c = campo(el);
    if (c && !this.iniziali.has(c)) this.iniziali.set(c, valoreDi(c));
  }

  /** Un campo e' cambiato (eventi input e change): la pagina e' modificata se un valore e' diverso da quello di partenza. */
  cambiato(el: EventTarget | null): void {
    if (this.pagine() === 0 || salvatoSubito(el)) return;
    const c = campo(el);
    if (!c) {
      // file scelto o altro elemento senza valore da confrontare
      if (el instanceof HTMLInputElement) this.segna();
      return;
    }
    if (!this.iniziali.has(c)) {
      // cambiato senza fuoco (es. una casella cliccata dove il browser non le da' il fuoco): per una spunta il valore
      // di partenza e' l'opposto, per gli altri campi non si conosce e la modifica conta
      if (c instanceof HTMLInputElement && c.type === 'checkbox') this.iniziali.set(c, String(!c.checked));
      else {
        this.segna();
        return;
      }
    }
    this.controlla();
  }

  /**
   * Ricalcola dai campi se la pagina e' modificata e lo restituisce. Serve anche quando i valori tornano quelli di
   * partenza senza eventi (es. "Annulla" di una modifica rimette i dati salvati).
   */
  controlla(): boolean {
    if (this.pagine() === 0) return false;
    const campiCambiati = [...this.iniziali].some(([el, valore]) => el.isConnected && valoreDi(el) !== valore);
    this._modificato.set(this.azioni || campiCambiati);
    return this.modificato();
  }

  /** "Esci senza salvare" (true) o "Resta sulla pagina" (false). */
  chiediUscita(): Observable<boolean> {
    const t = this.injector.get(TranslateService);
    return this.injector.get(UiService).chiedi(t.instant('modifiche-non-salvate.messaggio') as string, {
      conferma: t.instant('modifiche-non-salvate.esci') as string,
      annulla: t.instant('modifiche-non-salvate.resta') as string,
    });
  }

  /** Dati salvati, inviati o eliminati: uscendo non c'e' piu' niente da chiedere. */
  salvate(): void {
    this.azzera();
  }

  private azzera(): void {
    this.iniziali.clear();
    this.azioni = false;
    this._modificato.set(false);
  }

  /** Ora dell'ultimo salvataggio di ciascun documento in questa sessione (chiave es. "ordine-12"). */
  private readonly ultimiSalvataggi = signal<Readonly<Record<string, Date>>>({});

  /**
   * Documento salvato adesso: la barra dei pulsanti mostra "Salvato alle ...". Vale anche quando la pagina si ricrea
   * (dopo il primo salvataggio l'indirizzo passa da #/ordine-missione a #/ordine-missione/<id>).
   */
  segnaSalvataggio(chiave: string): void {
    this.ultimiSalvataggi.update((s) => ({ ...s, [chiave]: new Date() }));
  }

  ultimoSalvataggio(chiave: string | null | undefined): Date | null {
    return chiave ? (this.ultimiSalvataggi()[chiave] ?? null) : null;
  }

  registra(): void {
    this.pagine.update((n) => n + 1);
  }

  /** La pagina si chiude: le sue modifiche non valgono per la pagina successiva. */
  rilascia(): void {
    this.pagine.update((n) => Math.max(0, n - 1));
    // la pagina nuova (creata prima o dopo la chiusura di questa) non ha ancora modifiche dell'utente
    this.azzera();
  }
}

/**
 * Uscita con "Chiudi" da una pagina con modifiche non salvate: chiede conferma prima di cambiare pagina ("Esci senza
 * salvare" o "Resta sulla pagina"). Vale per tutte le rotte (rotta() in rotte.ts).
 */
export const confermaUscita: CanDeactivateFn<unknown> = () => {
  const daChiudi = chiusuraRichiesta;
  chiusuraRichiesta = false;
  const modifiche = inject(ModificheService);
  if (!daChiudi || !modifiche.controlla()) return true;
  // "Chiudi" (history.back) o tasto indietro del browser: il browser e' gia' sulla voce precedente della cronologia
  const indietro = inject(Router).currentNavigation()?.trigger === 'popstate' && modifiche.tornaIndietro();
  const precedente = location.href;
  const statoPrecedente: unknown = history.state;
  return modifiche
    .chiediUscita()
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
