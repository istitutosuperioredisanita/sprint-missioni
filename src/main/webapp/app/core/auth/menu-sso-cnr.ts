/**
 * Caricamento su richiesta del menu SSO del CNR.
 *
 * Lo script del CNR (create-cnr-sso-menu.js) costruisce i pulsanti "app" e "utente" con jQuery e i popover di
 * Bootstrap 3, e usa le icone Glyphicons. L'applicazione non usa queste librerie, quindi non le
 * carica all'avvio: la build produce sso-cnr.js (jQuery e i plugin Bootstrap) e sso-cnr.css (Glyphicons, tooltip,
 * popover) senza inserirli in index.html (angular.json, voci con inject: false), e questo modulo li carica solo
 * quando l'accesso avviene con Keycloak, insieme allo script del CNR.
 */

/** Indirizzo dello script del CNR che crea il menu SSO. */
export const SCRIPT_SSO_CNR = 'https://apps.cnr.it/content/js/create-cnr-sso-menu.js';

/** Funzioni esposte dallo script del CNR. */
export interface CreateSsoCnrMenu {
  createAppsMenuAndButton(target: string, opzioni: object): void;
  createUserMenuAndButton(target: string, opzioni: object): void;
}

let caricamento: Promise<CreateSsoCnrMenu> | null = null;

function aggiungi<T extends HTMLElement>(elemento: T, carica: (e: T) => void): Promise<void> {
  return new Promise((risolvi, rifiuta) => {
    elemento.addEventListener('load', () => risolvi(), { once: true });
    elemento.addEventListener('error', () => rifiuta(new Error('caricamento non riuscito')), { once: true });
    carica(elemento);
    document.head.appendChild(elemento);
  });
}

function script(src: string): Promise<void> {
  return aggiungi(document.createElement('script'), (s) => {
    s.src = src;
    // in ordine: lo script del CNR va eseguito dopo jQuery e Bootstrap
    s.async = false;
  });
}

function foglioDiStile(href: string): Promise<void> {
  return aggiungi(document.createElement('link'), (l) => {
    l.rel = 'stylesheet';
    l.href = href;
  });
}

/**
 * Carica una sola volta stili, jQuery, Bootstrap e lo script del CNR, e restituisce il suo oggetto
 * CreateSsoCnrMenu. Se qualcosa non si carica la promessa e' rifiutata e il prossimo tentativo riparte da capo.
 */
export function caricaMenuSsoCnr(): Promise<CreateSsoCnrMenu> {
  caricamento ??= (async () => {
    const base = document.baseURI;
    // lo stile non blocca il menu: senza, i pulsanti funzionano comunque
    void foglioDiStile(new URL('sso-cnr.css', base).href).catch(() => undefined);
    await script(new URL('sso-cnr.js', base).href);
    await script(SCRIPT_SSO_CNR);
    const sso = (window as unknown as { CreateSsoCnrMenu?: CreateSsoCnrMenu }).CreateSsoCnrMenu;
    if (!sso) {
      throw new Error('CreateSsoCnrMenu non disponibile');
    }
    return sso;
  })().catch((errore: unknown) => {
    caricamento = null;
    throw errore;
  });
  return caricamento;
}
