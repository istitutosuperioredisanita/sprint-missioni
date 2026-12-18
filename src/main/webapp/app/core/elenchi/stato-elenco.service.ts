import { Injectable, inject } from '@angular/core';

import { chiudiVersoHome, richiediChiusura } from '../routing/modifiche-non-salvate';
import { SessioneAppService } from '../sessione/sessione-app.service';

/** Dopo "Chiudi" i filtri si ripristinano solo se l'elenco si riapre entro questo tempo. */
const VALIDITA_RIPRISTINO_MS = 30000;

/** Elenco da cui si e' aperto il documento: chiave dei filtri, rotta dell'elenco e documento aperto. */
const CHIAVE_ORIGINE = 'statoElencoOrigine';
interface Origine {
  chiave: string;
  rotta: string;
  documento: string;
}

/** Le prime due parti del percorso ("/ordine-missione/5/D" -> "/ordine-missione/5"). */
const documentoDi = (percorso: string) => '/' + percorso.replace(/^[#/]+/, '').split('/').slice(0, 2).join('/');

/**
 * "Chiudi": torna alla schermata subito precedente, come il tasto indietro del browser. Se non c'e' una pagina
 * precedente (documento aperto da un indirizzo diretto) si va alla home.
 */
export function tornaIndietro(): void {
  if (!precedenteNellApp()) {
    chiudiVersoHome();
    return;
  }
  richiediChiusura();
  history.back();
}

/** Voci della cronologia del sito (Navigation API, dove il browser la offre). */
interface VoceCronologia {
  index: number;
  url: string | null;
}

/**
 * C'e' una voce precedente dell'applicazione a cui tornare. Con la Navigation API si guarda la voce prima di questa
 * fra quelle dello stesso sito: non c'e' per un documento aperto da un indirizzo diretto ("indietro" uscirebbe
 * dall'applicazione senza chiedere conferma delle modifiche), ed e' inutile se e' il login (che riporterebbe qui).
 * Senza la Navigation API si guarda solo la lunghezza della cronologia.
 */
function precedenteNellApp(): boolean {
  const nav = (window as { navigation?: { currentEntry?: VoceCronologia | null; entries?: () => VoceCronologia[] } }).navigation;
  const voce = nav?.currentEntry;
  if (!voce || !nav.entries) return history.length > 1;
  const precedente = voce.index > 0 ? nav.entries()[voce.index - 1] : undefined;
  return !!precedente?.url && !/#\/login(?:[/?]|$)/.test(precedente.url);
}

/** Cambia l'indirizzo senza aggiungere una voce alla cronologia (es. dopo il primo salvataggio di un documento). */
export function sostituisciIndirizzo(percorso: string): void {
  location.replace(percorso.startsWith('#') ? percorso : '#' + percorso);
}

const chiaveRipristino = (chiave: string) => chiave + '_ripristina';

/**
 * Filtri degli elenchi, ripristinati solo tornando con "Chiudi".
 * I dati restano nella sessione del browser.
 */
@Injectable({ providedIn: 'root' })
export class StatoElencoService {
  private readonly session = inject(SessioneAppService);

  /** Salva i filtri; con rotta e documento ricorda anche da quale elenco si e' aperto quale documento. */
  salva(chiave: string, stato: unknown, rotta?: string, documento?: string): void {
    this.session.storageSet(chiave, stato);
    this.session.storageRemove(chiaveRipristino(chiave));
    if (rotta && documento) this.session.storageSet(CHIAVE_ORIGINE, { chiave, rotta, documento: documentoDi(documento) } satisfies Origine);
  }

  /** Il documento aperto non arriva piu' da un elenco (es. si e' tornati alla home). */
  dimenticaOrigine(): void {
    this.session.storageRemove(CHIAVE_ORIGINE);
  }

  /**
   * "Chiudi" di un documento: se era stato aperto da un elenco si torna a quell'elenco, con gli stessi filtri,
   * la stessa UO/dipendente e la stessa pagina, anche se nel documento si e' passati da altre pagine
   * (mezzi, dettagli di spesa). Altrimenti si torna alla pagina precedente.
   */
  chiudiDocumento(chiaveElencoPredefinita: string): void {
    const origine = this.session.storageGet<Origine>(CHIAVE_ORIGINE);
    const qui = documentoDi(location.hash);
    if (origine && origine.documento === qui && this.session.storageGet(origine.chiave)) {
      this.richiediRipristino(origine.chiave);
      richiediChiusura();
      location.replace('#' + origine.rotta);
      return;
    }
    this.richiediRipristino(chiaveElencoPredefinita);
    tornaIndietro();
  }

  richiediRipristino(chiave: string): void {
    if (this.session.storageGet(chiave)) {
      this.session.storageSet(chiaveRipristino(chiave), new Date().getTime());
    }
  }

  leggi<T>(chiave: string): T | null {
    const stato = this.session.storageGet<T>(chiave);
    const richiesta = this.session.storageGet<number>(chiaveRipristino(chiave));
    this.session.storageRemove(chiave);
    this.session.storageRemove(chiaveRipristino(chiave));
    if (stato && richiesta && new Date().getTime() - richiesta <= VALIDITA_RIPRISTINO_MS) {
      return stato;
    }
    return null;
  }
}
