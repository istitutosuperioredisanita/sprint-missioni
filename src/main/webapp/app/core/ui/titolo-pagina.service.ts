import { inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { filter } from 'rxjs';

import { percorsoCorrente } from '../auth/auth.service';
import { AnnunciService } from './annunci.service';

/** Attesa dopo l'ultimo cambio del titolo prima di annunciarlo: i titoli con nomi e numeri si completano dopo. */
const ATTESA_ANNUNCIO_MS = 400;

/** Titolo della finestra: "<pagina> - <applicazione>", oppure solo l'applicazione. */
export function titoloFinestra(pagina: string | null | undefined, applicazione: string): string {
  const p = (pagina ?? '').replace(/\s+/g, ' ').trim();
  return p && p !== applicazione ? `${p} - ${applicazione}` : applicazione;
}

/**
 * Titolo di ogni pagina (WCAG 2.4.2) e annuncio del cambio di pagina ai lettori di schermo.
 * Il titolo e' quello che la pagina mostra (il primo h1/h2 dentro <main>), gia' tradotto e con nomi e numeri; in home,
 * dove il primo titolo e' il saluto, e' "Home". Il titolo segue i cambi del testo (dati caricati dopo, cambio di
 * lingua). Dopo una navigazione il nuovo titolo si annuncia una volta (AnnunciService); al primo caricamento
 * no, perche' il lettore di schermo legge gia' il titolo della finestra. Si crea all'avvio (app.config.ts).
 */
@Injectable({ providedIn: 'root' })
export class TitoloPaginaService {
  private readonly title = inject(Title);
  private readonly translate = inject(TranslateService);
  private readonly annunci = inject(AnnunciService);

  /** Titolo della pagina corrente com'e' mostrato (briciole di pane), vuoto in home. */
  readonly pagina = signal('');

  private osservatore?: MutationObserver;
  /** Dopo una navigazione: il titolo si annuncia (anche quando si completa con i dati caricati dopo). */
  private daAnnunciare = false;
  private navigazioni = 0;
  private ultimo = '';
  private paginaAnnunciata = '';

  constructor() {
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.nuovaPagina());
    this.translate.onLangChange.subscribe(() => this.aggiorna());
  }

  private nuovaPagina(): void {
    this.daAnnunciare = this.navigazioni++ > 0;
    this.ultimo = '';
    this.osservatore?.disconnect();
    const main = document.getElementById('contenuto');
    if (main && typeof MutationObserver === 'function') {
      this.osservatore = new MutationObserver(() => this.aggiorna());
      this.osservatore.observe(main, { childList: true, subtree: true, characterData: true });
    }
    this.aggiorna();
  }

  /** Testo della pagina corrente: "Home" in home, altrimenti il primo titolo dentro <main>. */
  private testoPagina(): string | null {
    const path = percorsoCorrente();
    if (path === '/' || path === '') return this.translate.instant('global.menu.home') as string;
    const titolo = document.querySelector<HTMLElement>('#contenuto h1, #contenuto h2');
    return titolo?.textContent ?? null;
  }

  private aggiorna(): void {
    const applicazione = this.translate.instant('global.title') as string;
    const pagina = (this.testoPagina() ?? '').replace(/\s+/g, ' ').trim();
    const testo = titoloFinestra(pagina, applicazione);
    if (testo === this.ultimo) return;
    this.ultimo = testo;
    this.paginaAnnunciata = pagina || applicazione;
    this.pagina.set(pagina);
    this.title.setTitle(testo);
    if (this.daAnnunciare) this.annunci.annunciaPagina(this.paginaAnnunciata, ATTESA_ANNUNCIO_MS);
  }
}
