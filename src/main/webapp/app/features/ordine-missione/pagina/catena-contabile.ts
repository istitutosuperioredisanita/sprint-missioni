import { computed, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { UnitaOrganizzativa } from '../../../core/modelli/modelli';
import { ProxyService } from '../../../core/proxy/proxy.service';
import { Cdr, Cds, Gae, Modulo, Nazione, SiglaOrdineService, Voce } from './sigla-ordine.service';

/** Campi della parte contabile comuni a ordine e rimborso. */
export interface CampiContabili {
  anno?: number | null;
  cdsSpesa?: string | null;
  cdsRich?: string | null;
  uoSpesa?: string | null;
  cdrSpesa?: string | null;
  pgProgetto?: number | null;
  modulo?: string | null;
  gae?: string | null;
  voce?: string | null;
  uoCompetenza?: string | null;
}

export interface OpzioniCatenaContabile {
  sigla: SiglaOrdineService;
  proxy: ProxyService;
  /** Modello corrente della pagina. */
  modello: () => CampiContabili;
  /** Aggiorna i campi del modello della pagina. */
  aggiorna: (campi: Partial<CampiContabili>) => void;
  /** Campo in cui va il CdS trovato da caricaCds: cdsSpesa (ordine) o cdsRich (rimborso). */
  campoCds: 'cdsSpesa' | 'cdsRich';
  /** Dopo che la UO della spesa e' stata impostata perche' unica (prima della ricerca dei CdR). */
  dopoUoUnica?: (uo: string) => void;
}

const opzioneCds = (c: Cds) => ({ valore: c.cd_proprio_unita, testo: `${c.cd_proprio_unita} ${c.ds_unita_organizzativa}` });
const opzioneUo = (u: UnitaOrganizzativa) => ({ valore: u.cd_unita_organizzativa, testo: `${u.cd_unita_organizzativa} ${u.ds_unita_organizzativa}` });

/**
 * Ricerche SIGLA a cascata della parte contabile, comuni all'ordine e al rimborso di missione:
 * CdS → UO → CdR → modulo e GAE, voci di bilancio, CdS e UO di competenza, nazioni.
 * Tiene gli elenchi per le select e, quando un elenco ha una sola voce, la imposta nel modello della pagina
 * (stesso comportamento dei vecchi controller). Le azioni sui campi (annulla/ricarica) restano nelle pagine,
 * perche' ordine e rimborso azzerano campi diversi.
 */
export class CatenaContabile {
  readonly elencoCds = signal<Cds[]>([]);
  readonly elencoCdsCompetenza = signal<Cds[]>([]);
  readonly nazioni = signal<Nazione[]>([]);
  readonly elencoUo = signal<UnitaOrganizzativa[]>([]);
  /** null finche' non si e' scelto un CdS di competenza. */
  readonly elencoUoCompetenza = signal<UnitaOrganizzativa[] | null>(null);
  readonly elencoCdr = signal<Cdr[]>([]);
  readonly elencoModuli = signal<Modulo[]>([]);
  readonly elencoGae = signal<Gae[]>([]);
  readonly elencoVoci = signal<Voce[]>([]);
  /** Ricerca delle GAE in corso. */
  readonly workingRestGae = signal(false);

  /** Voci delle select della parte contabile (codice e descrizione), per app-ricerca-select. */
  readonly opz = {
    cds: computed(() => this.elencoCds().map(opzioneCds)),
    cdsCompetenza: computed(() => this.elencoCdsCompetenza().map(opzioneCds)),
    nazioni: computed(() => this.nazioni().map((n) => ({ valore: n.pg_nazione, testo: n.ds_nazione }))),
    uo: computed(() => this.elencoUo().map(opzioneUo)),
    uoCompetenza: computed(() => (this.elencoUoCompetenza() ?? []).map(opzioneUo)),
    cdr: computed(() => this.elencoCdr().map((c) => ({ valore: c.cd_centro_responsabilita, testo: `${c.cd_centro_responsabilita} ${c.ds_cdr}` }))),
    gae: computed(() => this.elencoGae().map((g) => ({ valore: g.cd_linea_attivita, testo: `${g.cd_linea_attivita} ${g.ds_linea_attivita}` }))),
    voci: computed(() => this.elencoVoci().map((v) => ({ valore: v.cd_elemento_voce, testo: `${v.cd_elemento_voce} ${v.ds_elemento_voce}` }))),
  };

  constructor(private readonly opzioni: OpzioniCatenaContabile) {}

  private get sigla(): SiglaOrdineService {
    return this.opzioni.sigla;
  }

  private aggiorna(campi: Partial<CampiContabili>): void {
    this.opzioni.aggiorna(campi);
  }

  /** Nuovo CdS di competenza: si toglie la UO di competenza e si cercano quelle del CdS. */
  cambiaCdsCompetenza(anno: number, cds: string): void {
    this.aggiorna({ uoCompetenza: null });
    this.caricaUoCompetenza(anno, cds, null);
  }

  /** CdS dell'anno: se unico si imposta, altrimenti quello richiesto va in testa all'elenco. */
  caricaCds(anno: number, cds: string | null | undefined): void {
    const campo = this.opzioni.campoCds;
    this.sigla.cds(anno).subscribe({
      next: (lista) => {
        if (!lista) {
          this.elencoCds.set([]);
          return;
        }
        if (lista.length === 1) {
          this.elencoCds.set(lista);
          this.aggiorna({ [campo]: lista[0].cd_proprio_unita });
        } else if (cds) {
          this.elencoCds.set([...lista.filter((c) => c.cd_proprio_unita === cds), ...lista.filter((c) => c.cd_proprio_unita !== cds)]);
          this.aggiorna({ [campo]: cds });
        }
      },
      error: () => undefined,
    });
  }

  caricaCdsCompetenza(anno: number): void {
    this.sigla.cds(anno).subscribe({
      next: (lista) => this.elencoCdsCompetenza.set(lista ?? []),
      error: () => undefined,
    });
  }

  caricaNazioni(): void {
    this.sigla.nazioni().subscribe((lista) => {
      if (lista !== undefined) this.nazioni.set(lista);
    });
  }

  /** UO della spesa del CdS; se unica si imposta e si cercano i suoi CdR. */
  caricaUo(anno: number, cds: string | null | undefined, uoRich: string | null | undefined): void {
    void this.opzioni.proxy.getUos(anno, cds ?? null, uoRich ?? undefined).then((result) => {
      if (result && result.data) {
        const elementi = result.data.elements;
        this.elencoUo.set(elementi ?? []);
        if (elementi && elementi.length === 1) {
          const uo = elementi[0].cd_unita_organizzativa;
          this.aggiorna({ uoSpesa: uo });
          this.opzioni.dopoUoUnica?.(uo);
          this.caricaCdr(uo, 'N');
        }
      } else {
        this.elencoUo.set([]);
      }
    });
  }

  caricaUoCompetenza(anno: number, cds: string | null | undefined, uo: string | null | undefined): void {
    this.elencoUoCompetenza.set([]);
    if (!cds) return;
    void this.opzioni.proxy.getUos(anno, cds, uo ?? undefined).then((result) => {
      if (result && result.data) {
        const elementi = result.data.elements;
        this.elencoUoCompetenza.set(elementi ?? []);
        if (elementi && elementi.length === 1) this.aggiorna({ uoCompetenza: elementi[0].cd_unita_organizzativa });
      } else {
        this.elencoUoCompetenza.set([]);
      }
    });
  }

  /** Toglie l'elenco delle UO di competenza (CdS di competenza tolto). */
  svuotaUoCompetenza(): void {
    this.elencoUoCompetenza.set(null);
  }

  /**
   * CdR della UO; se unico si imposta e, salvo daQuery === 'S' (caricamento di un documento esistente),
   * si cercano GAE e moduli.
   */
  caricaCdr(uo: string | null | undefined, daQuery: string): void {
    this.elencoCdr.set([]);
    if (!uo) return;
    this.sigla.cdr(uo).subscribe({
      next: (lista) => {
        if (lista === undefined) return;
        this.elencoCdr.set(lista);
        if (lista.length === 1) {
          this.aggiorna({ cdrSpesa: lista[0].cd_centro_responsabilita });
          if (daQuery !== 'S') {
            const m = this.opzioni.modello();
            this.caricaGae(m.anno!, m.pgProgetto, m.cdrSpesa, m.uoSpesa);
            this.caricaModulo(m.anno!, m.uoSpesa, m.pgProgetto);
          }
        }
      },
      error: () => undefined,
    });
  }

  /** Moduli della UO; con un solo modulo se ne salva la descrizione (campo 'modulo'), come i vecchi controller. */
  caricaModulo(anno: number, uo: string | null | undefined, pgProgetto: number | null | undefined): void {
    this.elencoModuli.set([]);
    if (!uo) return;
    this.sigla.moduli(anno, uo, pgProgetto).subscribe({
      next: (lista) => {
        this.elencoModuli.set(lista ?? []);
        if (lista && lista.length === 1) this.aggiorna({ modulo: lista[0].ds_progetto });
      },
      error: () => undefined,
    });
  }

  caricaGae(anno: number, modulo: number | null | undefined, cdr: string | null | undefined, uo: string | null | undefined): void {
    this.elencoGae.set([]);
    if (!(cdr || modulo || uo)) return;
    // senza modulo e senza CdR i vecchi controller si interrompevano: non c'e' nulla da cercare
    if (!modulo && !cdr) return;
    this.workingRestGae.set(true);
    this.sigla.gae(anno, modulo, cdr, uo).subscribe({
      next: (lista) => {
        this.workingRestGae.set(false);
        if (lista === undefined) return;
        this.elencoGae.set(lista);
        if (lista.length === 1) this.aggiorna({ gae: lista[0].cd_linea_attivita });
      },
      error: () => this.workingRestGae.set(false),
    });
  }

  /**
   * Voci di bilancio da una delle ricerche SIGLA (voci dell'ordine o delle missioni); se unica si imposta.
   * Con svuotaInErrore l'elenco si svuota quando la ricerca fallisce.
   */
  caricaVoci(ricerca: Observable<Voce[] | undefined>, svuotaInErrore: boolean): void {
    ricerca.subscribe({
      next: (lista) => {
        this.elencoVoci.set(lista ?? []);
        if (lista && lista.length === 1) this.aggiorna({ voce: lista[0].cd_elemento_voce });
      },
      error: () => {
        if (svuotaInErrore) this.elencoVoci.set([]);
      },
    });
  }
}
