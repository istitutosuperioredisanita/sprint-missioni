import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { disabled, form, FormField, maxLength } from '@angular/forms/signals';
import { TooltipDirective } from '../../../shared/tooltip/tooltip.directive';
import { IntestazioneDocumentoComponent } from '../../../shared/stato-documento/intestazione-documento.component';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { DateService, dataOraLocale } from '../../../core/date/date-utils.service';
import { StatoElencoService, sostituisciIndirizzo } from '../../../core/elenchi/stato-elenco.service';
import { AccountUtente, BancaTerzo, InquadramentoSigla, ModalitaPagamento } from '../../../core/modelli/modelli';
import { ProxyService } from '../../../core/proxy/proxy.service';
import { SessioneAppService } from '../../../core/sessione/sessione-app.service';
import { UiService } from '../../../core/ui/ui.service';
import { AllegatiOrdineComponent } from '../../../shared/allegati-ordine/allegati-ordine.component';
import { InfoAccountComponent } from '../../../shared/info-account/info-account.component';
import { IntervalloDateOraComponent } from '../../../shared/intervallo-date-ora/intervallo-date-ora.component';
import { RicercaSelectComponent } from '../../../shared/ricerca-select/ricerca-select.component';
import { UtenteLavoroComponent } from '../../../shared/utente-lavoro/utente-lavoro.component';
import { formatoData, validaPerUo } from '../../annullamenti/annullamento-base';
import { CronologiaOrdineComponent } from '../../ordine-missione/pagina/cronologia.component';
import { ImpegnoInfoComponent } from '../../ordine-missione/pagina/impegno-info.component';
import { dataPerServer, Ordine } from '../../ordine-missione/pagina/ordine-missione.service';
import { SiglaOrdineService } from '../../ordine-missione/pagina/sigla-ordine.service';
import { CatenaContabile } from '../../ordine-missione/pagina/catena-contabile';
import { opzioneBanca, opzioneModalitaPagamento } from '../../ordine-missione/pagina/mandato-anticipo';
import { AllegatoAnnullamento, AnticipoOrdine, AzioneRimborso, Rimborso, RimborsoForm, rimborsoForm, RimborsoMissioneService } from './rimborso-missione.service';
import { IconaComponent } from '../../../shared/icona/icona.component';
import { CaricamentoComponent } from '../../../shared/caricamento/caricamento.component';
import { SpuntaComponent } from '../../../shared/spunta/spunta.component';
import { CAMPI } from '../../../shared/campo';
import { StatoSalvataggioComponent } from '../../../shared/stato-salvataggio/stato-salvataggio.component';
import { ModificheService } from '../../../core/routing/modifiche-non-salvate';
import { TracciaModificheDirective } from '../../../shared/form/traccia-modifiche.directive';
import { formattaEuro } from '../../../core/formato/formato';
import { IndiceSezioniComponent, mancantiPerSezione, VoceIndice, mancantiVoce } from '../../../shared/indice-sezioni/indice-sezioni.component';
import { ScheletroComponent } from '../../../shared/scheletro/scheletro.component';
import {
  campiObbligatoriMancanti,
  erroreDi,
  perTestid,
  RiepilogoErroriComponent,
} from '../../../shared/riepilogo-errori/riepilogo-errori.component';
import { CalloutComponent } from '../../../shared/callout/callout.component';

/** Elenchi di scelta di ProxyService (valueTipiMissione, valueTrattamenti). */
const TIPI_MISSIONE = [
  { tipo: 'Italia', value: 'I' },
  { tipo: 'Estera', value: 'E' },
];
const TRATTAMENTI = [
  { trattamento: 'Rimborso Documentato', value: 'R' },
  { trattamento: 'Trattamento Alternativo di Missione', value: 'T' },
];

const CAMPI_DATA = ['dataInizioMissione', 'dataFineMissione', 'dataInizioEstero', 'dataFineEstero'] as const;

/** Date del server (stringhe ISO) come Date. */
function conDate<T extends Rimborso>(r: T): T {
  const copia: Rimborso = { ...r };
  for (const campo of CAMPI_DATA) {
    const v = copia[campo];
    if (v && !(v instanceof Date)) copia[campo] = new Date(v as string);
  }
  return copia as T;
}

/** Data e ora locali senza fuso (aaaa-mm-ggThh:mm:ss) per i parametri della rotta dei dettagli. */

const euro = (v: unknown) => formattaEuro(v);

/** Date di frontiera (trattamento alternativo): il secondo intervallo di date della pagina. */
const FRONTIERA_INIZIO = '[data-testid="date-frontiera"] [data-testid="data-inizio"]';
const FRONTIERA_FINE = '[data-testid="date-frontiera"] [data-testid="data-fine"]';

/**
 * Rimborso di missione (rotta '#/rimborso-missione/:idMissione?/:validazione?').
 * Scelta dell'ordine da
 * rimborsare, dati di pagamento (anche quelli del mandato dell'anticipo salvati sull'ordine), ricerche SIGLA a cascata,
 * controllo dell'inquadramento, flussi di invio e di validazione.
 */
/** Sezione della pagina di ciascun campo obbligatorio (indice delle sezioni). */
const SEZIONI_RIMBORSO: Record<string, readonly string[]> = {
  'sezione-dati': [...['nazione', 'destinazione', 'oggetto', 'data-inizio', 'data-fine', 'modpag', 'banca'].map(perTestid), FRONTIERA_INIZIO, FRONTIERA_FINE],
  'sezione-spese': ['cds-spesa', 'uo-spesa', 'cdr-spesa'].map(perTestid),
};

@Component({
  selector: 'app-rimborso-missione',
  imports: [CalloutComponent, ScheletroComponent, IndiceSezioniComponent, StatoSalvataggioComponent, IconaComponent, IntestazioneDocumentoComponent, FormField,
    SpuntaComponent,
    ...CAMPI,
    CaricamentoComponent,
    TooltipDirective,
    TranslatePipe,
    AllegatiOrdineComponent,
    CronologiaOrdineComponent,
    ImpegnoInfoComponent,
    InfoAccountComponent,
    IntervalloDateOraComponent,
    RicercaSelectComponent,
    RiepilogoErroriComponent,
    TracciaModificheDirective,
    UtenteLavoroComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './rimborso-missione.component.html',
  styleUrls: ['../../ordine-missione/pagina/ordine-missione.component.scss', './rimborso-missione.component.scss'],
})
export class RimborsoMissioneComponent implements OnInit {
  private readonly servizio = inject(RimborsoMissioneService);
  private readonly sigla = inject(SiglaOrdineService);
  private readonly session = inject(SessioneAppService);
  private readonly ui = inject(UiService);
  private readonly proxy = inject(ProxyService);
  private readonly dateService = inject(DateService);
  private readonly statoElenco = inject(StatoElencoService);
  private readonly translate = inject(TranslateService);

  // --- modifiche non salvate e campi obbligatori
  private readonly modifiche = inject(ModificheService);
  /** Cresce a ogni tentativo di salvataggio: da li' in poi i campi obbligatori vuoti sono segnalati. */
  protected readonly tentativoSalvataggio = signal(0);
  /** Campi obbligatori vuoti (gli stessi che il server rifiuta), solo dopo un tentativo di salvataggio. */
  protected readonly erroriCampi = computed(() => (this.tentativoSalvataggio() ? this.campiObbligatori() : []));
  protected readonly frontieraInizio = FRONTIERA_INIZIO;
  protected readonly frontieraFine = FRONTIERA_FINE;

  protected readonly tipiMissione = TIPI_MISSIONE;
  protected readonly trattamenti = TRATTAMENTI;
  protected readonly euro = euro;
  protected readonly formatoData = formatoData;

  // --- parametri della rotta e stato della pagina
  readonly idMissione = signal<string | undefined>(undefined);
  readonly validazione = signal<string | undefined>(undefined);
  readonly modello = signal<RimborsoForm>(rimborsoForm({}));
  /**
   * Campi scritti a mano del rimborso (signal forms sul modello). Le regole dicono quando ogni campo
   * è bloccato.
   */
  protected readonly campi = form(this.modello, (f) => {
    for (const c of [f.destinazione, f.oggetto, f.cup]) disabled(c, () => this.bloccatoDatiOrdine());
    for (const c of [f.esercizioOriginaleObbligazione, f.pgObbligazione]) disabled(c, () => this.bloccatoDatiOrdine());
    for (const c of [f.altreSpeseAntImporto, f.speseTerziImporto]) disabled(c, () => this.bloccatoSpese());
    disabled(f.noteUtilizzoTaxiNoleggio, () => this.bloccato());
    maxLength(f.noteRespingi, 2000);
    disabled(f.noteRespingi, () => this.noteRespingiBloccate());
  });
  readonly accountModel = signal<AccountUtente | null>(null);
  readonly showEsisteRimborsoMissione = signal(false);
  readonly disabilitaRimborsoMissione = signal(false);
  readonly utenteAbilitatoValidareUo = signal<'S' | 'N'>('N');
  readonly utenteAbilitatoValidareUoContrAmm = signal<'S' | 'N'>('N');
  readonly missioneEstera = signal(false);
  readonly missioneEsteraConTam = signal(false);
  /** Dati di pagamento presi dal mandato definitivo dell'ordine: non modificabili. */
  readonly datiPagamentoDaOrdine = signal(false);
  /** L'ordine ha una richiesta di anticipo: compare la sezione dei dati del mandato. */
  readonly ordineConAnticipo = signal(false);
  private readonly giaRimborsato = 'N';
  private oggi: Date | undefined;

  // --- dati SIGLA del dipendente
  private terzoSigla: { cd_terzo: number; cd_anag?: unknown } | null = null;
  readonly inquadramento = signal<InquadramentoSigla[] | null>(null);
  readonly modalitaPagamentos = signal<ModalitaPagamento[] | null>(null);
  readonly terzoModalitaPagamentos = signal<BancaTerzo[]>([]);

  // --- elenchi
  readonly elencoOrdiniMissione = signal<Ordine[] | null>(null);
  /** Ricerche SIGLA a cascata della parte contabile (comuni con l'ordine). */
  protected readonly contabile = new CatenaContabile({
    sigla: this.sigla,
    proxy: this.proxy,
    modello: () => this.modello(),
    aggiorna: (campi) => this.aggiorna(campi as Partial<Rimborso>),
    campoCds: 'cdsRich',
  });
  readonly allegatiAnnullamento = signal<AllegatoAnnullamento[]>([]);

  // --- opzioni per i campi di ricerca
  protected readonly opzOrdini = computed(() =>
    (this.elencoOrdiniMissione() ?? []).map((o) => ({
      valore: o.id as number,
      testo: `${o.anno} / ${o.numero} - Dal ${formatoData(o.dataInizioMissione as string)} Al ${formatoData(o.dataFineMissione as string)} - ${o.destinazione} - ${o.oggetto}`,
    })),
  );
  protected readonly opzModPag = computed(() => (this.modalitaPagamentos() ?? []).map(opzioneModalitaPagamento));
  protected readonly opzBanche = computed(() => this.terzoModalitaPagamentos().map(opzioneBanca));

  // --- condizioni della vista (campi bloccati e visibili)
  /** Dati presi dall'ordine (tipo, destinazione, oggetto, date, impegno, CUP, ...): modificabili solo in validazione a rimborso chiuso. */
  protected readonly bloccatoDatiOrdine = computed(() => !this.validazione() || !this.disabilitaRimborsoMissione());
  /** Dati del richiedente (frontiera, taxi): bloccati in validazione o a rimborso non modificabile. */
  protected readonly bloccato = computed(() => !!this.validazione() || this.disabilitaRimborsoMissione());
  protected readonly bloccatoPagamento = computed(() => this.bloccato() || this.datiPagamentoDaOrdine());
  protected readonly bloccatoSpese = computed(() => {
    const m = this.modello();
    return this.bloccato() || (!m.idOrdineMissione && !m.ordineMissione?.id);
  });
  protected readonly bloccatoCds = computed(() => this.bloccatoDatiOrdine() || !this.modello().numero);
  protected readonly bloccatoUo = computed(() => !this.modello().cdsSpesa || this.bloccatoCds());
  protected readonly bloccatoVoce = computed(() => {
    const m = this.modello();
    return m.stato === 'DEF' || !this.disabilitaRimborsoMissione() || m.statoFlusso === 'INV' || !this.validazione();
  });
  protected readonly bloccatoCdr = computed(() => this.bloccatoVoce() || !this.modello().uoSpesa);
  /** GAE: bloccata come CdR e voce (rimborso definitivo, inviato alla firma, non in modifica) o senza GAE da scegliere. */
  protected readonly bloccatoGae = computed(() => this.contabile.elencoGae().length === 0 || !this.modello().cdrSpesa || this.bloccatoVoce());
  protected readonly bloccatoOrdine = computed(() => !this.modalitaPagamentos() || !this.inquadramento() || !this.elencoOrdiniMissione());
  protected readonly taxiNonNellOrdine = computed(() => this.modello().ordineMissione?.utilizzoTaxi === 'N');
  protected readonly intestazione = computed(() => {
    const m = this.modello();
    return { numero: `${m.anno}/${m.numero}`, data: dataPerServer(m.dataInserimento) ?? '' };
  });
  protected readonly motivoFlusso = computed(() => {
    const m = this.modello();
    return !!m.commentoFlusso && m.stato === 'INS' && (m.statoFlusso === 'RUO' || m.statoFlusso === 'RUS');
  });
  protected readonly validatore = computed(() => this.utenteAbilitatoValidareUo() === 'S' || this.utenteAbilitatoValidareUoContrAmm() === 'S');
  protected readonly mostraNoteRespingi = computed(() => {
    return this.showEsisteRimborsoMissione() && this.modello().stato !== 'INS' && this.utenteAbilitatoValidareUo() === 'S' && !this.disabilitaRimborsoMissione();
  });
  protected readonly noteRespingiBloccate = computed(() => {
    const m = this.modello();
    return (!(m.stato === 'CON' && m.statoFlusso === 'INS') && this.utenteAbilitatoValidareUo() === 'N') || this.disabilitaRimborsoMissione();
  });
  protected readonly mostraConferma = computed(
    () => !this.validazione() && this.showEsisteRimborsoMissione() && this.modello().stato === 'INS' && !this.disabilitaRimborsoMissione(),
  );
  protected readonly mostraValida = computed(
    () => this.showEsisteRimborsoMissione() && this.modello().stato !== 'INS' && this.validatore() && !this.disabilitaRimborsoMissione(),
  );
  protected readonly mostraCompleta = computed(() => this.showEsisteRimborsoMissione() && this.validazione() === 'D');
  protected readonly mostraSalva = computed(() => {
    const m = this.modello();
    return !this.disabilitaRimborsoMissione() && ((m.stato === 'CON' && this.validatore()) || m.stato === 'INS' || !this.showEsisteRimborsoMissione());
  });
  protected readonly mostraStampa = computed(() => this.showEsisteRimborsoMissione() && this.modello().stato === 'DEF');
  protected readonly mostraScarica = computed(() => this.showEsisteRimborsoMissione() && this.modello().stato !== 'INS' && this.modello().stato !== 'ANN');
  protected readonly mostraElimina = computed(
    () => this.showEsisteRimborsoMissione() && this.modello().stato === 'INS' && !this.disabilitaRimborsoMissione() && this.validazione() !== 'S',
  );
  protected readonly allegatiModificabili = computed(() => !this.disabilitaRimborsoMissione() && (!this.validazione() || this.validazione() === 'N'));

  readonly linkStampa = computed(() => `api/rest/public/printRimborsoMissione?idMissione=${this.modello().id}`);
  readonly linkScarica = computed(() => `api/rest/public/zipDocumentiRimborsoMissione?idMissione=${this.modello().id}`);

  linkAllegato(id: number): string {
    return `api/rest/public/getAttachment?id=${id}`;
  }

  ngOnInit(): void {
    if (!this.session.account()) return;
    const params = this.session.routeParams();
    this.idMissione.set(params['idMissione']);
    this.validazione.set(params['validazione']);
    this.session.storageSet('accountWork', null);
    void this.dateService.today().then((oggi) => {
      if (oggi) this.oggi = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
    });
    if (this.idMissione() !== undefined && this.idMissione() !== '') {
      this.caricaEsistente(this.idMissione()!);
    }
    // altrimenti il dipendente lo sceglie app-utente-lavoro (o e' l'utente collegato): vedi onUtente
  }

  // ===================== dipendente (inserimento)

  /** Dipendente scelto da app-utente-lavoro (reloadUserWork); null quando si cambia la UO (reloadUoWork). */
  onUtente(account: AccountUtente | null): void {
    if (!account) {
      this.accountModel.set(null);
      this.session.storageSet('accountWork', null);
      this.modello.set(rimborsoForm({}));
      this.elencoOrdiniMissione.set(null);
      return;
    }
    this.recuperoDatiTerzoSigla(account);
    this.restOrdiniMissioneDaRimborsare(account);
    this.accountModel.set(account);
    this.session.storageSet('accountWork', account);
  }

  /** Scelta della UO per l'utente speciale: abilitazione alla validazione (reloadUoWork). */
  onSceltaUtente(uo: string | null): void {
    this.gestioneUtenteAbilitatoValidare(uo);
  }

  private restOrdiniMissioneDaRimborsare(account: AccountUtente): void {
    this.servizio.daRimborsare(account.login, this.giaRimborsato).subscribe((lista) => this.elencoOrdiniMissione.set(lista));
  }

  private recuperoDatiTerzoSigla(account: AccountUtente): void {
    const cf = account['codice_fiscale'] as string | undefined;
    if (!cf) {
      this.ui.error('Codice Fiscale non presente.');
      return;
    }
    void this.proxy.getTerzo(cf).then((ret) => {
      const terzo = ret?.data?.elements?.[0];
      if (terzo) {
        this.terzoSigla = terzo;
        void this.proxy.getInquadramento(terzo.cd_anag).then((inq) => {
          const elementi = inq?.data?.elements;
          if (elementi && elementi.length > 0) {
            this.inquadramento.set(elementi);
          } else {
            this.ui.error('Inquadramento non trovato');
          }
        });
        void this.proxy.getModalitaPagamento(terzo.cd_terzo).then((mp) => {
          if (mp && mp.data && mp.data.elements) this.modalitaPagamentos.set(mp.data.elements);
        });
      } else {
        this.ui.error('Errore recupero dati per il codice fiscale ' + cf);
      }
    });
  }

  private recuperoDatiTerzoModalitaPagamento(cdTerzo: number, tipoPagamento: string): void {
    void this.proxy.getTerzoModalitaPagamento(cdTerzo, tipoPagamento).then((ret) => {
      if (!ret || !ret.data || !ret.data.elements) return;
      const banche = ret.data.elements;
      this.terzoModalitaPagamentos.set(banche);
      if (banche.length === 1 && !this.modello().pgBanca) {
        this.aggiorna({ pgBanca: banche[0].pg_banca, iban: banche[0].codice_iban });
      }
    });
  }

  private inizializzaFormPerInserimento(account: AccountUtente): void {
    const a = account as Record<string, unknown> & AccountUtente;
    const m: Rimborso = {
      nominativo: `${a.lastName} ${a.firstName}`,
      qualificaRich: a['profilo'],
      livelloRich: a['livello'],
      codiceFiscale: a['codice_fiscale'],
      dataNascita: a['data_nascita'],
      luogoNascita: a['comune_nascita'],
      validato: 'N',
      datoreLavoroRich: a['struttura_appartenenza'],
      matricola: a['matricola'],
      uoRich: this.proxy.buildUoRichiedenteSiglaFromUoSiper(account),
      cdsRich: a['codice_uo'] ? String(a['codice_uo']).substring(0, 3) : '',
    };
    if (a['comune_residenza'] && a['cap_residenza']) m['comuneResidenzaRich'] = `${a['comune_residenza']} - ${a['cap_residenza']}`;
    if (a['comune_residenza']) m['comuneResidenzaRich'] = a['comune_residenza'];
    if (a['indirizzo_completo_residenza']) m['indirizzoResidenzaRich'] = a['indirizzo_completo_residenza'];
    this.missioneEsteraConTam.set(false);
    this.missioneEstera.set(false);
    m.uid = a.login;
    const oggi = this.oggi ?? new Date();
    m.dataInserimento = oggi;
    m.anno = oggi.getFullYear();
    if (this.terzoSigla && this.terzoSigla.cd_terzo) m.cdTerzoSigla = this.terzoSigla.cd_terzo;
    this.disabilitaRimborsoMissione.set(false);
    this.modello.set(rimborsoForm(m));
  }

  private serviziRestInizialiInserimento(): void {
    const m = this.modello();
    this.contabile.caricaNazioni();
    this.contabile.caricaCds(m.anno!, m['cdsRich'] as string);
    this.restUoRich(m.anno!, m['cdsRich'] as string, m['uoRich'] as string);
    this.restCapitoli(m.anno!);
    this.contabile.caricaCdsCompetenza(m.anno!);
  }

  /** Scelta dell'ordine da rimborsare: il rimborso parte dai dati dell'ordine. */
  reloadOrdineMissione(idOrdineMissione: number): void {
    const o = (this.elencoOrdiniMissione() ?? []).find((x) => x.id === idOrdineMissione);
    if (!o) return;
    this.inizializzaFormPerInserimento(this.accountModel()!);
    this.serviziRestInizialiInserimento();
    const m = this.modello();
    this.aggiorna(
      conDate({
        idOrdineMissione,
        ordineMissione: o,
        comuneResidenzaRich: m['comuneResidenzaRich'] || o['comuneResidenzaRich'],
        indirizzoResidenzaRich: m['indirizzoResidenzaRich'] || o['indirizzoResidenzaRich'],
        domicilioFiscaleRich: o['domicilioFiscaleRich'],
        datoreLavoroRich: o['datoreLavoroRich'],
        contrattoRich: o['contrattoRich'],
        qualificaRich: o['qualificaRich'],
        livelloRich: o['livelloRich'],
        priorita: o.priorita,
        oggetto: o.oggetto,
        destinazione: o.destinazione,
        nazione: o.nazione,
        tipoMissione: o.tipoMissione,
        trattamento: o.trattamento,
        dataInizioMissione: o.dataInizioMissione,
        dataFineMissione: o.dataFineMissione,
        voce: o.voce,
        gae: o.gae,
        cdrRich: o['cdrRich'],
        cdsSpesa: o.cdsSpesa,
        uoSpesa: o.uoSpesa,
        cdrSpesa: o.cdrSpesa,
        cdsCompetenza: o.cdsCompetenza,
        uoCompetenza: o.uoCompetenza,
        pgProgetto: o.pgProgetto,
        cdcdsObbligazione: o['cdcdsObbligazione'],
        esercizioOriginaleObbligazione: o.esercizioOriginaleObbligazione,
        esercizioObbligazione: o['esercizioObbligazione'],
        pgObbligazione: o.pgObbligazione,
        utilizzoTaxi: o.utilizzoTaxi,
        personaleAlSeguito: o['personaleAlSeguito'],
        utilizzoAutoNoleggio: o.utilizzoAutoNoleggio,
        noteUtilizzoTaxiNoleggio: o.noteUtilizzoTaxiNoleggio,
        partenzaDa: o.partenzaDa,
        importoPresunto: o.importoPresunto,
        cup: o.cup,
        cug: o['cug'],
        presidente: o.presidente,
        totaleRimborsoComplessivo: 0,
        totaleRimborsoSenzaAnticipi: 0,
        autoPropria: o.utilizzoAutoPropria,
      }),
    );
    const r = this.modello();
    if (r.uoSpesa) {
      this.contabile.caricaUo(r.anno!, r.cdsSpesa, r.uoSpesa);
      this.contabile.caricaModulo(r.anno!, r.uoSpesa, r.pgProgetto);
      this.contabile.caricaGae(r.anno!, r.pgProgetto, r.cdrSpesa, r.uoSpesa);
    }
    if (r.cdsCompetenza) this.contabile.caricaCdsCompetenza(r.anno!);
    if (r.uoCompetenza) this.contabile.caricaUoCompetenza(r.anno!, r.cdsCompetenza, r.uoCompetenza);
    if (r.cdrSpesa) this.contabile.caricaCdr(r.uoSpesa, 'S');
    this.aggiorna({ anticipoRicevuto: 'N', speseTerziRicevute: 'N', rimborso0: 'N' });
    this.verificaMandatoOrdinePerNuovoRimborso(idOrdineMissione);
    this.inizializzaForm();
  }

  // ===================== dati di pagamento dal mandato dell'anticipo

  private applicaDatiMandatoOrdine(a: AnticipoOrdine): void {
    this.aggiorna({
      modpag: a.modpag,
      tipoPagamento: a.tipoPagamento,
      pgBanca: a.pgBanca,
      iban: a.iban,
      anticipoRicevuto: a.anticipoRicevuto || 'N',
      anticipoAnnoMandato: a.anticipoAnnoMandato,
      anticipoNumeroMandato: a.anticipoNumeroMandato,
      anticipoImporto: a.anticipoImporto,
    });
    if (a.tipoPagamento && this.terzoSigla) this.recuperoDatiTerzoModalitaPagamento(this.terzoSigla.cd_terzo, a.tipoPagamento);
  }

  /** Nuovo rimborso: con richiesta di anticipo e' consentito solo se il mandato e' salvato in definitivo. */
  private verificaMandatoOrdinePerNuovoRimborso(idOrdineMissione: number): void {
    this.datiPagamentoDaOrdine.set(false);
    this.ordineConAnticipo.set(false);
    this.servizio.anticipoOrdine(idOrdineMissione).subscribe((anticipo) => {
      this.ordineConAnticipo.set(!!(anticipo && anticipo.id));
      if (!anticipo || !anticipo.id || this.modello().idOrdineMissione !== idOrdineMissione) return;
      if (anticipo.statoMandato !== 'DEF') {
        this.ui.error(
          "Per l'ordine di missione selezionato è stato richiesto l'anticipo: il rimborso potrà essere inserito solo dopo che il validatore avrà salvato i dati del mandato sull'ordine.",
        );
        // rimborso non inseribile: la sezione Dati Mandato Anticipo non deve comparire
        this.ordineConAnticipo.set(false);
        this.datiPagamentoDaOrdine.set(false);
        this.modello.set(rimborsoForm({}));
        return;
      }
      this.datiPagamentoDaOrdine.set(true);
      this.applicaDatiMandatoOrdine(anticipo);
    });
  }

  /** Rimborso esistente: i dati restano quelli del rimborso, non modificabili se l'ordine ha il mandato definitivo. */
  private impostaDatiPagamentoDaOrdine(idOrdineMissione: number | undefined): void {
    this.datiPagamentoDaOrdine.set(false);
    this.ordineConAnticipo.set(false);
    if (!idOrdineMissione) return;
    this.servizio.anticipoOrdine(idOrdineMissione).subscribe((anticipo) => {
      this.ordineConAnticipo.set(!!(anticipo && anticipo.id));
      this.datiPagamentoDaOrdine.set(!!(anticipo && anticipo.id && anticipo.statoMandato === 'DEF'));
    });
  }

  onChangeModpag(modpag: string): void {
    const trovata = (this.modalitaPagamentos() ?? []).find((m) => m.cd_modalita_pag === modpag);
    if (!trovata) return;
    this.aggiorna({ tipoPagamento: trovata.ti_pagamento, iban: null, pgBanca: null });
    if (this.terzoSigla) this.recuperoDatiTerzoModalitaPagamento(this.terzoSigla.cd_terzo, trovata.ti_pagamento);
  }

  onChangeTerzoModpag(pgBanca: number): void {
    const banca = this.terzoModalitaPagamentos().find((b) => b.pg_banca === pgBanca);
    if (banca) this.aggiorna({ iban: banca.codice_iban });
  }

  // ===================== rimborso esistente

  private caricaEsistente(id: string): void {
    this.servizio.get(id).subscribe((model) => {
      if (!model) return;
      const account = this.session.account()!;
      const dopoAccount = (a: AccountUtente) => {
        this.accountModel.set(a);
        this.session.storageSet('accountWork', a);
        this.recuperoDatiTerzoSigla(a);
        if (model.tipoPagamento && model.cdTerzoSigla) this.recuperoDatiTerzoModalitaPagamento(model.cdTerzoSigla, model.tipoPagamento);
      };
      if (model.uid === account.login) {
        dopoAccount(account);
      } else {
        void this.proxy.getPerson(model.uid!).then((persona) => {
          if (persona) dopoAccount(persona);
        });
      }
      this.contabile.caricaNazioni();
      this.contabile.caricaCds(model.anno!, model.cdsSpesa);
      this.contabile.caricaCdsCompetenza(model.anno!);
      this.contabile.caricaUo(model.anno!, model.cdsSpesa, model.uoSpesa);
      this.contabile.caricaUoCompetenza(model.anno!, model.cdsCompetenza, model.uoCompetenza);
      this.contabile.caricaCdr(model.uoSpesa, 'S');
      this.contabile.caricaModulo(model.anno!, model.uoSpesa, model.pgProgetto);
      this.contabile.caricaGae(model.anno!, model.pgProgetto, model.cdrSpesa, model.uoSpesa);
      this.restCapitoli(model.anno!);
      this.modello.set(rimborsoForm(conDate(model)));
      this.impostaDatiPagamentoDaOrdine(model.ordineMissione?.id);
      if (model.stato === 'ANA') {
        this.servizio.allegatiAnnullamento(model.id!).subscribe({
          next: (a) => this.allegatiAnnullamento.set(a ?? []),
          error: () => this.allegatiAnnullamento.set([]),
        });
      }
      this.inizializzaFormPerModifica();
      if (model.validaAmm === 'N') {
        this.gestioneUtenteAbilitatoValidareContrAmm(model.uoContrAmm);
        this.utenteAbilitatoValidareUo.set('N');
      } else {
        this.gestioneUtenteAbilitatoValidare(model.uoSpesa);
      }
      if (model.stato === 'DEF' && model.cdCdsSigla) this.recuperoDatiMandatoMissioneSigla(model);
    });
  }

  private recuperoDatiMandatoMissioneSigla(rimborso: Rimborso): void {
    void this.proxy.getMandatiMissioneSigla(rimborso).then((ret) => {
      let stato = 'Missione in Liquidazione';
      const mandato = ret?.data?.elements?.[0];
      if (mandato) {
        const msg = 'Mandato ' + mandato.pg_mandato;
        if (mandato.dt_pagamento) {
          stato = `${msg} pagato il ${formatoData(mandato.dt_pagamento)}`;
        } else if (mandato.dt_trasmissione) {
          stato = `${msg} inviato in Banca il ${formatoData(mandato.dt_trasmissione)}`;
        } else if (mandato.dt_emissione) {
          stato = `${msg} emesso il ${formatoData(mandato.dt_emissione)}, non ancora inviato in Banca`;
        }
      }
      this.aggiorna({ statoPagamento: stato });
    });
  }

  private impostaDisabilitaRimborsoMissione(): boolean {
    const m = this.modello();
    return (
      m.stato === 'DEF' ||
      m.statoFlusso === 'APP' ||
      m.stato === 'ANN' ||
      m.stato === 'ANA' ||
      (m.stato === 'CON' && (m.statoFlusso === 'INV' || m.statoFlusso === 'FPF' || m.statoFlusso === 'APP'))
    );
  }

  private inizializzaFormPerModifica(): void {
    this.showEsisteRimborsoMissione.set(true);
    if (this.validazione() === 'S') this.imposta('daValidazione', 'S');
    this.disabilitaRimborsoMissione.set(this.impostaDisabilitaRimborsoMissione());
    const m = this.modello();
    if (m.ordineMissione) this.elencoOrdiniMissione.set([m.ordineMissione]);
    this.inizializzaForm();
  }

  private inizializzaForm(): void {
    const m = this.modello();
    if (m.tipoMissione === 'E') {
      this.missioneEsteraConTam.set(m.trattamento === 'T');
    } else {
      this.missioneEstera.set(false);
    }
    this.onChangeTipoMissione();
    this.dateFrontieraIniziali();
  }

  /**
   * Il widget delle date di frontiera di un rimborso aperto dalla rotta proponeva le date della missione
   * quando quelle di imbarco/sbarco non erano ancora valorizzate.
   */
  private dateFrontieraIniziali(): void {
    const m = this.modello();
    if (!this.idMissione() || !this.missioneEsteraConTam() || m.dataInizioEstero) return;
    this.aggiorna({ dataInizioEstero: m.dataInizioMissione ?? null, dataFineEstero: m.dataFineEstero ?? m.dataFineMissione ?? null });
  }

  // ===================== modello

  imposta<K extends keyof Rimborso>(campo: K, valore: Rimborso[K]): void {
    this.aggiorna({ [campo]: valore } as Partial<Rimborso>);
  }

  /** Cambia dei campi del rimborso; quelli del form restano sempre valorizzati (un testo null diventa vuoto). */
  private aggiorna(patch: Partial<Rimborso>): void {
    this.modello.update((m) => rimborsoForm({ ...m, ...patch }));
  }

  private get anno(): number {
    return this.modello().anno!;
  }

  onChangeTipoMissione(): void {
    const m = this.modello();
    if (m.tipoMissione === 'E') {
      if (!m.trattamento) {
        this.aggiorna({ trattamento: 'R' });
        this.missioneEsteraConTam.set(false);
      }
      this.missioneEstera.set(true);
    } else {
      this.aggiorna({ trattamento: 'R', nazione: null, dataInizioEstero: null, dataFineEstero: null });
      this.missioneEstera.set(false);
      this.missioneEsteraConTam.set(false);
    }
  }

  // ===================== ricerche SIGLA a cascata

  /** UO e CdR del richiedente (restUoRich / restCdrRich): impostati se unici. */
  private restUoRich(anno: number, cds: string, uoRich: string): void {
    void this.proxy.getUos(anno, cds, uoRich).then((result) => {
      const elementi = result?.data?.elements;
      if (elementi && elementi.length === 1) {
        const uo = elementi[0].cd_unita_organizzativa;
        this.aggiorna({ uoRich: uo });
        this.sigla.cdr(uo).subscribe({
          next: (lista) => {
            if (lista && lista.length === 1) this.aggiorna({ cdrRich: lista[0].cd_centro_responsabilita });
          },
          error: () => undefined,
        });
      }
    });
  }

  /** Voci di bilancio delle missioni; in errore resta l'elenco precedente. */
  private restCapitoli(anno: number): void {
    this.contabile.caricaVoci(this.sigla.vociMissioni(anno), false);
  }

  // ===================== azioni sui campi della parte contabile

  private annullaModulo(): void {
    this.aggiorna({ gae: null, pgProgetto: null });
  }
  private annullaCdr(): void {
    this.annullaModulo();
    this.aggiorna({ cdrSpesa: null });
  }

  reloadCds(cds: string): void {
    this.annullaCdr();
    this.aggiorna({ uoSpesa: null });
    this.contabile.caricaUo(this.anno, cds, null);
  }

  reloadUo(uo: string): void {
    this.gestioneUtenteAbilitatoValidare(uo);
    this.annullaCdr();
    this.contabile.caricaCdr(uo, 'N');
  }

  reloadCdr(cdr: string): void {
    this.annullaModulo();
    const m = this.modello();
    this.contabile.caricaModulo(this.anno, m.uoSpesa, m.pgProgetto);
    this.contabile.caricaGae(this.anno, null, cdr, m.uoSpesa);
  }

  reloadCdsCompetenza(cds: string): void {
    this.contabile.cambiaCdsCompetenza(this.anno, cds);
  }

  private gestioneUtenteAbilitatoValidare(uo: string | null | undefined): void {
    this.utenteAbilitatoValidareUo.set(validaPerUo(this.session.account(), uo) ? 'S' : 'N');
  }

  private gestioneUtenteAbilitatoValidareContrAmm(uo: string | null | undefined): void {
    this.utenteAbilitatoValidareUoContrAmm.set(validaPerUo(this.session.account(), uo) ? 'S' : 'N');
  }

  // ===================== date

  onDataInizio(d: Date): void {
    this.aggiorna({ dataInizioMissione: d });
  }
  onDataFine(d: Date): void {
    this.aggiorna({ dataFineMissione: d });
  }
  onDataInizioEstero(d: Date): void {
    this.aggiorna({ dataInizioEstero: d });
  }
  onDataFineEstero(d: Date): void {
    this.aggiorna({ dataFineEstero: d });
  }

  // ===================== inquadramento

  /** Inquadramento valido per le date della missione (prima i rapporti DIP, poi qualunque rapporto, poi un misto). */
  private impostaInquadramento(): boolean {
    const elenco = this.inquadramento();
    if (!this.terzoSigla || !elenco) return true;
    const m = this.modello();
    const giorno = (v: unknown) => new Date(new Date(v as string).setHours(0, 0, 0, 0));
    const fine = giorno(m.dataFineMissione);
    const inizio = giorno(m.dataInizioMissione);
    let trovato = false;
    let inqMisto: number | null = null;
    let rappMisto: string | null = null;
    let mistoInizio = false;
    let mistoFine = false;
    const imposta = (i: InquadramentoSigla) => {
      this.aggiorna({ inquadramento: i.pg_rif_inquadramento, cdTipoRapporto: i.cd_tipo_rapporto });
      trovato = true;
    };
    const controllaMisto = (i: InquadramentoSigla) => {
      const ini = new Date(i.dt_ini_validita);
      const fin = new Date(i.dt_fin_validita);
      if (ini <= inizio && fin >= inizio) {
        inqMisto = i.pg_rif_inquadramento;
        rappMisto = i.cd_tipo_rapporto;
        mistoInizio = true;
      }
      if (ini <= fine && fin >= fine) mistoFine = true;
    };
    for (const i of elenco) {
      if (i.cd_tipo_rapporto !== 'DIP') continue;
      if (new Date(i.dt_ini_validita) <= inizio && new Date(i.dt_fin_validita) >= fine) {
        imposta(i);
      } else {
        controllaMisto(i);
      }
    }
    if (!trovato) {
      for (const i of elenco) {
        if (new Date(i.dt_ini_validita) <= inizio && new Date(i.dt_fin_validita) >= fine) {
          imposta(i);
        } else if (!mistoInizio || !mistoFine) {
          controllaMisto(i);
        }
      }
    }
    if (!trovato) {
      if (mistoInizio && mistoFine) {
        this.aggiorna({ inquadramento: inqMisto, cdTipoRapporto: rappMisto });
        return true;
      }
      this.ui.error('Per la data della missione non esiste un inquadramento valido.');
      return false;
    }
    return true;
  }

  // ===================== modifiche non salvate e campi obbligatori

  /** Dati salvati o scartati di proposito: uscendo non si chiede conferma e gli errori spariscono. */
  private salvato(): void {
    this.modifiche.salvate();
    this.tentativoSalvataggio.set(0);
  }

  /** Errore da mostrare sotto il campo con quel selettore (di solito il data-testid). */
  protected errore(selettore: string): string | null {
    return erroreDi(this.erroriCampi(), selettore.startsWith('[') ? selettore : perTestid(selettore));
  }

  /** Campi obbligatori che l'utente puo' valorizzare in questa pagina (controlloDatiObbligatoriDaGUI sul server). */
  /** Voci dell'indice delle sezioni, con i campi obbligatori vuoti di ciascuna (solo dove si possono modificare). */
  /**
   * Documento firmato: approvato e definitivo, anche se dopo e' stato annullato (l'annullamento parte sempre da un
   * documento definitivo). Confermato o inviato in firma non basta: l'indice e' tutto in verde solo da qui in poi.
   */
  protected readonly documentoCompleto = computed(() => ['DEF', 'ANN', 'ANA', 'ANC'].includes(this.modello().stato ?? ''));

  protected readonly vociIndice = computed<VoceIndice[]>(() => {
    // i campi si contano in ogni stato: la spunta verde c'e' appena quelli obbligatori della sezione sono compilati.
    // Nel documento non modificabile un campo vuoto non si puo' piu' correggere: niente conteggio, resta il punto grigio
    const n = mancantiPerSezione(this.campiObbligatori(true), SEZIONI_RIMBORSO);
    const dati = !this.bloccatoDatiOrdine() || !this.bloccatoPagamento();
    const spese = !this.bloccatoCds() || !this.bloccatoUo() || !this.bloccatoCdr();
    const voci: VoceIndice[] = [
      { id: 'sezione-dati', titolo: 'missione.form.box-dati', mancanti: mancantiVoce(n['sezione-dati'], dati) },
      { id: 'sezione-spese', titolo: 'missione.form.box-dati-fin', mancanti: mancantiVoce(n['sezione-spese'], spese) },
    ];
    if (this.ordineConAnticipo()) voci.push({ id: 'sezione-mandato', titolo: 'ordine-missione.mandato.titolo-mandato-anticipo' });
    voci.push({ id: 'sezione-aggiuntive', titolo: 'missione.form.box-add-auth' });
    if (this.modello().id) voci.push({ id: 'sezione-allegati', titolo: 'indice-sezioni.allegati' });
    if (this.modello().stato === 'ANA') voci.push({ id: 'sezione-annullamento', titolo: 'indice-sezioni.allegati-annullamento' });
    return voci;
  });

  /** Campi obbligatori vuoti. Con `ancheBloccati` si guardano anche nel documento non modificabile (indice delle sezioni). */
  private campiObbligatori(ancheBloccati = false) {
    const m = this.modello();
    const t = (chiave: string) => this.translate.instant(chiave) as string;
    const datiOrdine = ancheBloccati || !this.bloccatoDatiOrdine();
    const frontiera = this.missioneEsteraConTam() && (ancheBloccati || !this.bloccato());
    return campiObbligatoriMancanti(
      [
        { campo: perTestid('nazione'), etichetta: t('missione.form.nazione'), valore: m.nazione, attivo: datiOrdine && this.missioneEstera() },
        { campo: perTestid('destinazione'), etichetta: t('missione.form.destinazione-obbligatoria'), valore: m.destinazione, attivo: datiOrdine },
        { campo: perTestid('oggetto'), etichetta: t('missione.form.oggetto-obbligatorio'), valore: m.oggetto, attivo: datiOrdine },
        { campo: perTestid('data-inizio'), etichetta: t('rimborso-missione.form.data-inizio-obbligatoria'), valore: m.dataInizioMissione, attivo: datiOrdine },
        { campo: perTestid('data-fine'), etichetta: t('rimborso-missione.form.data-fine-obbligatoria'), valore: m.dataFineMissione, attivo: datiOrdine },
        { campo: FRONTIERA_INIZIO, etichetta: t('rimborso-missione.form.data-inizio-frontiera'), valore: m.dataInizioEstero, attivo: frontiera },
        { campo: FRONTIERA_FINE, etichetta: t('rimborso-missione.form.data-fine-frontiera'), valore: m.dataFineEstero, attivo: frontiera },
        { campo: perTestid('modpag'), etichetta: t('rimborso-missione.form.modalita-pagamento'), valore: m.modpag, attivo: !!m.anno && (ancheBloccati || !this.bloccatoPagamento()) },
        { campo: perTestid('banca'), etichetta: t('rimborso-missione.form.dati-modalita-pagamento'), valore: m.pgBanca, attivo: !!m.modpag && (ancheBloccati || !this.bloccatoPagamento()) },
        { campo: perTestid('cds-spesa'), etichetta: t('missione.form.cds-spesa'), valore: m.cdsSpesa, attivo: ancheBloccati || !this.bloccatoCds() },
        { campo: perTestid('uo-spesa'), etichetta: t('missione.form.uo-spesa'), valore: m.uoSpesa, attivo: ancheBloccati || !this.bloccatoUo() },
        { campo: perTestid('cdr-spesa'), etichetta: t('missione.form.cdr-spesa'), valore: m.cdrSpesa, attivo: ancheBloccati || !this.bloccatoCdr() },
      ],
      this.translate,
    );
  }

  /** Nuovo tentativo di salvataggio: true se i campi obbligatori ci sono, altrimenti compare il riepilogo degli errori. */
  private obbligatoriCompleti(): boolean {
    this.tentativoSalvataggio.update((n) => n + 1);
    return this.erroriCampi().length === 0;
  }

  // ===================== salvataggio e invio

  private testoRimborso(): string {
    const m = this.modello();
    return `Numero: ${m.numero} del ${dataPerServer(m.dataInserimento)}`;
  }

  save(): void {
    if (!this.obbligatoriCompleti()) return;
    if (this.modello().trattamento === 'R') this.aggiorna({ dataInizioEstero: null, dataFineEstero: null });
    if (!this.impostaInquadramento()) return;
    const m = this.modello();
    this.session.setRootValue('salvataggio', true);
    if (m.id !== undefined && (m.id as unknown) !== '') {
      this.servizio.salva('modify', m).subscribe({
        next: (valore) => {
          this.session.setRootValue('salvataggio', false);
          this.salvato();
          this.modifiche.segnaSalvataggio(`rimborso-${valore.id}`);
          this.modello.set(rimborsoForm(conDate(valore)));
          this.disabilitaRimborsoMissione.set(this.impostaDisabilitaRimborsoMissione());
          this.ui.ok_message('Rimborso Missione modificata in bozza con successo');
        },
        error: () => this.session.setRootValue('salvataggio', false),
      });
    } else {
      this.servizio.add(m).subscribe({
        next: (valore) => {
          this.session.setRootValue('salvataggio', false);
          this.salvato();
          this.modifiche.segnaSalvataggio(`rimborso-${valore.id}`);
          this.modello.set(rimborsoForm(conDate(valore)));
          this.inizializzaFormPerModifica();
          this.ui.ok_message('Rimborso Missione salvata in bozza con successo');
          sostituisciIndirizzo(`#/rimborso-missione/${valore.id}`);
        },
        error: () => this.session.setRootValue('salvataggio', false),
      });
    }
  }

  confirm(): void {
    if (!this.obbligatoriCompleti()) return;
    this.ui.confirmCRUD(
      `Si sta per confermare il Rimborso Missione ${this.testoRimborso()}. L'operazione avvierà il processo di autorizzazione e il rimborso non sarà più modificabile. Si desidera Continuare?`,
      () => this.azione('confirm', "Rimborso Missione confermato e inviato all'approvazione.", true),
    );
  }

  validateRimborsoMissione(): void {
    this.azione('confirm_validate', "Rimborso Missione confermato e inviato all'approvazione.", true);
  }

  ritornaMittenteRimborsoMissione(): void {
    this.azione('return_sender', 'Rimborso Missione respinto al mittente.', true);
  }

  finalizeRimborsoMissione(): void {
    this.azione('finalize', 'Rimborso Missione Completato.', false);
  }

  /** Invio del rimborso con una delle azioni del servizio, poi rilettura del rimborso. */
  private azione(azione: AzioneRimborso, messaggio: string, vaAllaHome: boolean): void {
    this.session.setRootValue('salvataggio', true);
    this.servizio.salva(azione, this.modello()).subscribe({
      next: () => {
        this.session.setRootValue('salvataggio', false);
        this.ui.ok_message(messaggio);
        this.servizio.get(this.modello().id!).subscribe((dati) => {
          if (!dati) return;
          this.salvato();
          this.modello.set(rimborsoForm(conDate(dati)));
          this.inizializzaFormPerModifica();
          if (vaAllaHome) location.hash = '#/';
        });
      },
      error: () => this.session.setRootValue('salvataggio', false),
    });
  }

  confirmDelete(): void {
    this.ui.confirmCRUD(`Confermi l'eliminazione del Rimborso Missione ${this.testoRimborso()}?`, () => {
      this.session.setRootValue('salvataggio', true);
      this.servizio.elimina(this.modello().id!).subscribe({
        next: () => {
          this.session.setRootValue('salvataggio', false);
          this.salvato();
          this.idMissione.set(undefined);
          this.modello.set(rimborsoForm({}));
          location.hash = '#/';
        },
        error: () => this.session.setRootValue('salvataggio', false),
      });
    },
    );
  }

  // ===================== navigazione

  previousPage(): void {
    this.statoElenco.chiudiDocumento('statoElencoRimborsiMissione');
  }

  goDettagliSpesa(): void {
    const m = this.modello();
    if (!m.id) {
      this.ui.error('Per poter inserire i dati di dettaglio delle spese è necessario prima salvare il rimborso della missione');
      return;
    }
    let inizio: string | Date | null | undefined;
    let fine: string | Date | null | undefined;
    if (m.tipoMissione === 'E' && m.trattamento === 'T') {
      if (!m.dataInizioEstero || !m.dataFineEstero) {
        this.ui.error('Valorizzare la data di imbarco in partenza e la data di sbarco del ritorno.');
        return;
      }
      inizio = m.dataInizioEstero;
      fine = m.dataFineEstero;
    } else {
      if (!m.dataInizioMissione || !m.dataFineMissione) {
        this.ui.error('Valorizzare le date inizio e fine missione.');
        return;
      }
      inizio = m.dataInizioMissione;
      fine = m.dataFineMissione;
    }
    const v = this.validazione();
    const modalita = v ? v : this.disabilitaRimborsoMissione() ? 'D' : 'N';
    location.hash = `#/rimborso-missione/rimborso-missione-dettagli/${m.id}/${modalita}/${dataOraLocale(inizio)}/${dataOraLocale(fine)}`;
  }
}
