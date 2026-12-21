import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { TranslateService } from '@ngx-translate/core';

import { StatoAppService } from '../../core/sessione/stato-app.service';
import { ElenchiService, OrdineMissione } from '../elenchi/elenchi.service';
import type { Faq } from '../faq/faq.component';
import { ContestoAssistente, FonteLocale, rispondiLocale } from './assistente-locale';

/** Azione proposta dall'assistente: aprire una pagina o un nuovo ordine gia' compilato. */
export interface AzioneAssistente {
  tipo: 'pagina' | 'proposta-ordine';
  pagina: string;
  id?: number | null;
  dati?: Record<string, string> | null;
  /** Numero del documento (anno/numero) da mostrare sul pulsante. */
  numero?: string;
}

export interface MessaggioAssistente {
  ruolo: 'utente' | 'assistente';
  testo: string;
  azioni?: AzioneAssistente[];
  /** Domande o scelte proposte come pulsanti (si inviano cliccandole). */
  suggerimenti?: string[];
  /** Chiave di traduzione dell'errore, al posto del testo. */
  errore?: string;
}

/** Dati della proposta di ordine (campi dell'ordine di missione). */
export type PropostaOrdine = Record<string, string>;

/** Pagine che l'assistente puo' aprire. */
const PAGINE: Record<string, (id?: number | null) => string | null> = {
  home: () => '/',
  'nuovo-ordine': () => '/ordine-missione',
  'elenco-ordini': () => '/elenco-ordini-missione',
  ordine: (id) => (id ? `/ordine-missione/${id}` : null),
  'nuovo-rimborso': () => '/rimborso-missione',
  'elenco-rimborsi': () => '/elenco-rimborsi-missione',
  rimborso: (id) => (id ? `/rimborso-missione/${id}` : null),
  'annullamento-ordine': () => '/annullamento-ordine-missione',
  'annullamento-rimborso': () => '/annullamento-rimborso-missione',
  'auto-propria': () => '/autoPropria',
  'dati-patente': () => '/datiPatente',
  faq: () => '/faq',
  manuali: () => '/manual',
};

/** Percorso della pagina di un'azione, o null se la pagina non e' tra quelle note. */
export function percorsoAzione(azione: AzioneAssistente): string | null {
  return PAGINE[azione.pagina]?.(azione.id) ?? null;
}

const CHIAVE = 'missioni-assistente';
/** Messaggi conservati nel browser. */
const MESSAGGI_CONSERVATI = 30;
/** Lunghezza massima di una domanda. */
export const MAX_CARATTERI_DOMANDA = 1000;

/**
 * Assistente senza intelligenza artificiale e senza costi: risponde nel browser con parole chiave, FAQ e documenti
 * dell'utente (vedi assistente-locale.ts). Conversazione e proposta di ordine da aprire.
 * La conversazione resta nel browser (sessionStorage, per utente): il server non la conserva.
 */
@Injectable({ providedIn: 'root' })
export class AssistenteService {
  private readonly http = inject(HttpClient);
  private readonly stato = inject(StatoAppService);
  private readonly elenchi = inject(ElenchiService);
  private readonly translate = inject(TranslateService);

  /** Conversazione ripresa dalla sessione: il pulsante compare solo dopo. */
  readonly pronto = signal(false);
  readonly messaggi = signal<MessaggioAssistente[]>([]);
  readonly inAttesa = signal(false);
  private proposta: { login: string; dati: PropostaOrdine } | null = null;
  /** Nuovo ordine in preparazione: la domanda successiva completa i dati che mancano. */
  private contesto: ContestoAssistente | null = null;

  /** Riprende la conversazione salvata nella sessione del browser. */
  verifica(): void {
    if (this.pronto()) return;
    const salvato = this.leggi();
    this.messaggi.set(salvato.messaggi);
    this.contesto = salvato.contesto;
    this.pronto.set(true);
  }

  async invia(testo: string): Promise<void> {
    const domanda = testo.trim().slice(0, MAX_CARATTERI_DOMANDA);
    if (!domanda || this.inAttesa()) return;
    this.aggiungi({ ruolo: 'utente', testo: domanda });
    this.inAttesa.set(true);
    try {
      const t = (k: string, p?: Record<string, unknown>) => this.translate.instant(k, p) as string;
      const r = await rispondiLocale(domanda, this.fonteLocale, t, new Date(), this.contesto);
      this.contesto = r.contesto ?? null;
      const m: MessaggioAssistente = { ruolo: 'assistente', testo: r.testo, azioni: r.azioni.filter(azioneValida) };
      if (r.suggerimenti?.length) m.suggerimenti = r.suggerimenti;
      this.aggiungi(m);
    } catch {
      this.aggiungi({ ruolo: 'assistente', testo: '', errore: 'assistente.errore.generico' });
    } finally {
      this.inAttesa.set(false);
    }
  }

  /** Dati per le risposte: FAQ (lette una volta) e documenti dell'utente collegato, con gli elenchi dell'app. */
  private faq: Promise<Faq[]> | null = null;
  private readonly fonteLocale: FonteLocale = {
    faq: () => (this.faq ??= firstValueFrom(this.http.get<Faq[]>('api/rest/config/faq')).then((f) => f ?? []).catch(() => {
      this.faq = null;
      return [];
    })),
    ordini: (anno) => this.documenti('ordini', anno),
    rimborsi: (anno) => this.documenti('rimborsi', anno),
  };

  private documenti(tipo: 'ordini' | 'rimborsi', anno: number): Promise<OrdineMissione[]> {
    const filtri = { user: this.login(), anno, includiMissioniAnnullate: 'S' };
    return firstValueFrom(tipo === 'ordini' ? this.elenchi.ordini('T', filtri, null) : this.elenchi.rimborsi('T', filtri));
  }

  nuovaConversazione(): void {
    this.messaggi.set([]);
    this.contesto = null;
    this.salva();
  }

  /** Conserva la proposta di ordine: la pagina del nuovo ordine la prende con prendiProposta. */
  proponiOrdine(dati: PropostaOrdine): void {
    this.proposta = { login: this.login(), dati };
  }

  /** La proposta, una volta sola e solo per l'utente che l'ha chiesta. */
  prendiProposta(login: string | undefined): PropostaOrdine | null {
    const p = this.proposta;
    if (!p || !login || p.login !== login) return null;
    this.proposta = null;
    return p.dati;
  }

  private aggiungi(m: MessaggioAssistente): void {
    this.messaggi.update((elenco) => [...elenco, m].slice(-MESSAGGI_CONSERVATI));
    this.salva();
  }

  private login(): string {
    return this.stato.get<{ login?: string } | null>('account')?.login ?? '';
  }

  private leggi(): { messaggi: MessaggioAssistente[]; contesto: ContestoAssistente | null } {
    try {
      const salvato = JSON.parse(sessionStorage.getItem(CHIAVE) ?? 'null') as
        { login: string; messaggi: MessaggioAssistente[]; contesto?: ContestoAssistente | null } | null;
      if (salvato && salvato.login === this.login()) return { messaggi: salvato.messaggi, contesto: salvato.contesto ?? null };
    } catch {
      // conversazione illeggibile: si riparte
    }
    return { messaggi: [], contesto: null };
  }

  private salva(): void {
    try {
      sessionStorage.setItem(CHIAVE, JSON.stringify({ login: this.login(), messaggi: this.messaggi(), contesto: this.contesto }));
    } catch {
      // spazio esaurito o storage non disponibile: la conversazione resta solo in memoria
    }
  }
}

function azioneValida(a: AzioneAssistente): boolean {
  return a.tipo === 'proposta-ordine' ? !!a.dati : percorsoAzione(a) !== null;
}
