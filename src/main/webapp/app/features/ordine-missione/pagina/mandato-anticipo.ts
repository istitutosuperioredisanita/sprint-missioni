import { computed, signal } from '@angular/core';

import { AccountUtente, BancaTerzo, ModalitaPagamento } from '../../../core/modelli/modelli';
import { ProxyService, TerzoSigla } from '../../../core/proxy/proxy.service';
import { UiService } from '../../../core/ui/ui.service';
import { AnticipoMandato, OrdineMissioneService } from './ordine-missione.service';

/** Voci delle select di modalita' di pagamento e conto (ordine con anticipo, rimborso). */
export const opzioneModalitaPagamento = (m: ModalitaPagamento) => ({ valore: m.cd_modalita_pag, testo: m.ds_modalita_pag });
export const opzioneBanca = (b: BancaTerzo) => ({ valore: b.pg_banca, testo: `${b.ds_abicab} ${b.numero_conto} ${b.codice_iban}` });

export interface OpzioniMandatoAnticipo {
  servizio: OrdineMissioneService;
  proxy: ProxyService;
  ui: UiService;
  /** Indicatore "salvataggio in corso" della pagina. */
  salvataggio: (inCorso: boolean) => void;
  /** Dipendente dell'ordine (per il terzo SIGLA). */
  account: () => AccountUtente | null;
  /** Id e numero dell'ordine. */
  ordine: () => { id?: number | null; numero?: unknown };
  /** Ordine approvato e definitivo: solo allora c'e' la sezione del mandato. */
  firmatoDefinitivo: () => boolean;
  /** L'utente puo' validare per la UO dell'ordine. */
  utenteAbilitatoValidare: () => boolean;
  /** Dopo il salvataggio del mandato (es. niente piu' modifiche da segnalare uscendo). */
  salvato?: () => void;
}

/** Copia dell'anticipo senza i campi che il server non deve ricevere. */
function pulisci(anticipo: AnticipoMandato): AnticipoMandato {
  const copia = { ...anticipo };
  delete copia['ordineMissione'];
  delete copia['dataRichiesta'];
  delete copia['dataMandato'];
  return copia;
}

/**
 * Mandato dell'anticipo di un ordine approvato: modalita' di pagamento e banca del terzo SIGLA, verifica del
 * mandato (anno e numero) e salvataggio unico, dopo il quale i dati non sono piu' modificabili e passano al rimborso.
 */
export class MandatoAnticipoOrdine {
  readonly anticipo = signal<AnticipoMandato | null>(null);
  readonly verificato = signal(false);
  readonly terzo = signal<TerzoSigla | null>(null);
  readonly modalitaPagamento = signal<ModalitaPagamento[]>([]);
  readonly banche = signal<BancaTerzo[]>([]);

  readonly visibile = computed(() => !!this.anticipo() && this.opzioni.firmatoDefinitivo());
  readonly modificabile = computed(() => this.visibile() && this.opzioni.utenteAbilitatoValidare() && this.anticipo()!.statoMandato !== 'DEF');

  constructor(private readonly opzioni: OpzioniMandatoAnticipo) {}

  /** Legge l'anticipo dell'ordine (solo se approvato e definitivo) e i dati SIGLA del dipendente. */
  carica(): void {
    this.anticipo.set(null);
    this.terzo.set(null);
    const id = this.opzioni.ordine().id;
    if (!this.opzioni.firmatoDefinitivo() || !id) return;
    this.opzioni.servizio.anticipo(id).subscribe((anticipo) => {
      if (!anticipo || !anticipo.id) return;
      const a = pulisci(anticipo);
      if (!a.anticipoRicevuto) a.anticipoRicevuto = 'N';
      this.anticipo.set(a);
      // estremi già salvati con importo: mandato già verificato
      this.verificato.set(!!(a.anticipoAnnoMandato && a.anticipoNumeroMandato && a.anticipoImporto !== null && a.anticipoImporto !== undefined));
      this.caricaTerzo();
    });
  }

  /** Terzo SIGLA del dipendente, con modalita' di pagamento e banche (una volta sola, quando servono). */
  caricaTerzo(): void {
    const account = this.opzioni.account();
    const cf = account ? (account['codice_fiscale'] as string | undefined) : undefined;
    if (!this.anticipo() || this.terzo() || !cf) return;
    void this.opzioni.proxy.getTerzo(cf).then((ret) => {
      const terzo = ret?.data?.elements?.[0];
      if (terzo) {
        this.terzo.set(terzo);
        void this.opzioni.proxy.getModalitaPagamento(terzo.cd_terzo).then((mp) => {
          if (mp && mp.data) this.modalitaPagamento.set(mp.data.elements ?? []);
        });
        this.caricaBanche(this.anticipo()!.tipoPagamento);
      } else {
        this.opzioni.ui.error('Errore recupero dati SIGLA per il codice fiscale ' + cf);
      }
    });
  }

  private caricaBanche(tipoPagamento: string | null | undefined): void {
    this.banche.set([]);
    const terzo = this.terzo();
    if (!terzo || !tipoPagamento) return;
    void this.opzioni.proxy.getTerzoModalitaPagamento(terzo.cd_terzo, tipoPagamento).then((ret) => {
      if (ret && ret.data) {
        const banche = ret.data.elements ?? [];
        this.banche.set(banche);
        if (this.modificabile() && !this.anticipo()!.pgBanca && banche.length === 1) {
          this.imposta({ pgBanca: banche[0].pg_banca, iban: banche[0].codice_iban });
        }
      }
    });
  }

  imposta(patch: Partial<AnticipoMandato>): void {
    this.anticipo.update((a) => (a ? { ...a, ...patch } : a));
  }

  cambiaModalitaPagamento(modpag: string | null): void {
    this.imposta({ modpag, pgBanca: null, iban: null, tipoPagamento: null });
    const trovata = modpag ? this.modalitaPagamento().find((m) => m.cd_modalita_pag === modpag) : undefined;
    if (trovata) {
      this.imposta({ tipoPagamento: trovata.ti_pagamento });
      this.caricaBanche(trovata.ti_pagamento);
    }
  }

  cambiaBanca(pgBanca: number | null): void {
    const banca = pgBanca ? this.banche().find((b) => b.pg_banca === pgBanca) : undefined;
    this.imposta({ pgBanca, iban: banca ? banca.codice_iban : null });
  }

  /** Cambiando anno o numero il mandato va verificato di nuovo. */
  cambiaEstremi(patch: Partial<AnticipoMandato>): void {
    this.verificato.set(false);
    this.imposta({ ...patch, anticipoImporto: null });
  }

  /** Cerca il mandato in SIGLA: se esiste ed e' pagato ne riporta l'importo. */
  verifica(): void {
    const m = this.anticipo()!;
    if (!m.anticipoAnnoMandato || !m.anticipoNumeroMandato) {
      this.opzioni.ui.error("Indicare l'anno e il numero del mandato");
      return;
    }
    const terzo = this.terzo();
    if (!terzo) {
      this.opzioni.ui.error('Dati SIGLA del richiedente non ancora disponibili. Riprovare.');
      return;
    }
    this.verificato.set(false);
    void this.opzioni.proxy.getMandato(terzo.cd_terzo, m.anticipoAnnoMandato, m.anticipoNumeroMandato).then((ret) => {
      const dati = ret && ret.data && ret.data.elements ? ret.data.elements[0] : null;
      if (dati) {
        this.imposta({ anticipoImporto: dati.im_pagato_incassato });
        this.verificato.set(true);
      } else {
        this.imposta({ anticipoImporto: null });
        this.opzioni.ui.error('Il mandato specificato non esiste oppure è stato EMESSO ma non ancora PAGATO. Si prega di verificare.');
      }
    });
  }

  /** Controlla i dati e, dopo la conferma, li salva (una volta sola). */
  salva(): void {
    const m = this.anticipo()!;
    const ui = this.opzioni.ui;
    if (!m.modpag) {
      ui.error('Indicare la Modalità di Pagamento');
      return;
    }
    if (!m.pgBanca) {
      ui.error('Indicare i Dati della Modalità di Pagamento');
      return;
    }
    const datiMandatoIndicati = m.anticipoRicevuto === 'S' || m.anticipoAnnoMandato || m.anticipoNumeroMandato;
    if (datiMandatoIndicati && !(m.anticipoRicevuto === 'S' && m.anticipoAnnoMandato && m.anticipoNumeroMandato)) {
      ui.error("E' necessario indicare tutti i campi dell'anticipo ricevuto e del mandato, oppure nessuno.");
      return;
    }
    if (datiMandatoIndicati && !this.verificato()) {
      ui.error('Verificare l\'esistenza del mandato cliccando sull\'icona di ricerca (lente)');
      return;
    }
    ui.confirmCRUD(
      `Si stanno salvando i dati del mandato dell'Ordine di Missione Numero: ${this.opzioni.ordine().numero}. Dopo il salvataggio non saranno più modificabili e verranno riportati nel rimborso. Si desidera continuare?`,
      () => this.eseguiSalvataggio(),
    );
  }

  private eseguiSalvataggio(): void {
    this.opzioni.salvataggio(true);
    this.opzioni.servizio.salvaMandato(pulisci(this.anticipo()!)).subscribe({
      next: (risposta) => {
        this.opzioni.salvataggio(false);
        this.anticipo.set(pulisci(risposta));
        this.opzioni.salvato?.();
        this.opzioni.ui.ok_message('Dati del mandato salvati.');
      },
      error: () => this.opzioni.salvataggio(false),
    });
  }
}
