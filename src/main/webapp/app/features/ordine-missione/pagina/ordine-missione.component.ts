import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, OnInit, signal, untracked } from '@angular/core';
import { disabled, form, FormField, maxLength, min } from '@angular/forms/signals';
import { TooltipDirective } from '../../../shared/tooltip/tooltip.directive';
import { IntestazioneDocumentoComponent } from '../../../shared/stato-documento/intestazione-documento.component';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { DateService, dataOraLocale } from '../../../core/date/date-utils.service';
import { StatoElencoService, sostituisciIndirizzo } from '../../../core/elenchi/stato-elenco.service';
import { AccountUtente, Persona } from '../../../core/modelli/modelli';
import { ProxyService } from '../../../core/proxy/proxy.service';
import { SessioneAppService } from '../../../core/sessione/sessione-app.service';
import { UiService } from '../../../core/ui/ui.service';
import { AllegatiOrdineComponent } from '../../../shared/allegati-ordine/allegati-ordine.component';
import { InfoAccountComponent } from '../../../shared/info-account/info-account.component';
import { IntervalloDateOraComponent } from '../../../shared/intervallo-date-ora/intervallo-date-ora.component';
import { RicercaSelectComponent } from '../../../shared/ricerca-select/ricerca-select.component';
import { UtenteLavoroComponent } from '../../../shared/utente-lavoro/utente-lavoro.component';
import { formatoData, validaPerUo } from '../../annullamenti/annullamento-base';
import { CronologiaOrdineComponent } from './cronologia.component';
import { ImpegnoInfoComponent } from './impegno-info.component';
import { AnticipoMandato, AzioneOrdine, dataPerServer, Ordine, OrdineForm, ordineForm, OrdineMissioneService } from './ordine-missione.service';
import { numeroDa } from '../../../shared/form/campi';
import { SiglaOrdineService } from './sigla-ordine.service';
import { CatenaContabile } from './catena-contabile';
import { MandatoAnticipoOrdine, opzioneBanca, opzioneModalitaPagamento } from './mandato-anticipo';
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
import { AssistenteService, PropostaOrdine } from '../../assistente/assistente.service';

/** Elenchi di scelta di ProxyService (valueTipiMissione, valueLuoghiDiPartenza, ...). */
const TIPI_MISSIONE = [
  { tipo: 'Italia', value: 'I' },
  { tipo: 'Estera', value: 'E' },
];
const LUOGHI_DI_PARTENZA = [
  { partenza: 'Sede di Lavoro', value: 'S' },
  { partenza: 'Residenza/Domicilio Fiscale', value: 'R' },
  { partenza: 'Altro', value: 'A' },
];
const PRIORITA = [
  { priorita: 'Critica', value: '5' },
  { priorita: 'Importante', value: '3' },
  { priorita: 'Media', value: '1' },
];
const TRATTAMENTI = [
  { trattamento: 'Rimborso Documentato', value: 'R' },
  { trattamento: 'Trattamento Alternativo di Missione', value: 'T' },
];
const FONDI = [
  { fondo: 'Competenza', value: 'C' },
  { fondo: 'Residuo', value: 'R' },
];
const OBBLIGHI_RIENTRO = [
  { rientro: 'Sì', value: 'S' },
  { rientro: 'No', value: 'N' },
];



/** Date del server (stringhe ISO) come Date. */
function conDate(o: Ordine): Ordine {
  const aData = (v: unknown) => (v ? new Date(v as string) : v);
  return { ...o, dataInizioMissione: aData(o.dataInizioMissione) as Date | null, dataFineMissione: aData(o.dataFineMissione) as Date | null };
}

function giorno(d: Date | string): string {
  return formatoData(d);
}

/** Nome della rotta del mezzo e testo dell'errore se l'ordine non e' ancora salvato. */
const MEZZI = {
  autoPropria: { rotta: 'auto-propria', errore: "Per poter inserire i dati dell'auto propria è necessario prima salvare l'ordine di missione" },
  anticipo: { rotta: 'richiesta-anticipo', errore: "Per poter inserire i dati dell'anticipo è necessario prima salvare l'ordine di missione" },
  taxi: { rotta: 'taxi', errore: 'Per poter inserire i dati del taxi è necessario prima salvare l\'ordine di missione' },
  autoNoleggio: { rotta: 'autoNoleggio', errore: "Per poter inserire i dati dell'auto a noleggio è necessario prima salvare l'ordine di missione" },
};
type Mezzo = keyof typeof MEZZI;

/**
 * Ordine di missione (rotta '#/ordine-missione/:idMissione?/:validazione?').
 * Ricerche SIGLA a cascata (CdS, UO, CdR, GAE, voce), flussi di invio e di validazione.
 */
/** Sezione della pagina di ciascun campo obbligatorio (indice delle sezioni). */
const SEZIONI_ORDINE: Record<string, readonly string[]> = {
  'sezione-dati': ['nazione', 'destinazione', 'oggetto', 'partenza', 'partenza-altro', 'data-inizio', 'data-fine', 'obbligo-rientro'].map(perTestid),
  'sezione-spese': ['cds-spesa', 'uo-spesa', 'cdr-spesa', 'gae', 'importo-presunto'].map(perTestid),
};

@Component({
  selector: 'app-ordine-missione',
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
  templateUrl: './ordine-missione.component.html',
  styleUrl: './ordine-missione.component.scss',
})
export class OrdineMissioneComponent implements OnInit {
  private readonly servizio = inject(OrdineMissioneService);
  private readonly sigla = inject(SiglaOrdineService);
  private readonly session = inject(SessioneAppService);
  private readonly ui = inject(UiService);
  private readonly proxy = inject(ProxyService);
  private readonly dateService = inject(DateService);
  private readonly statoElenco = inject(StatoElencoService);
  private readonly translate = inject(TranslateService);
  private readonly assistente = inject(AssistenteService);

  protected readonly tipiMissione = TIPI_MISSIONE;
  protected readonly luoghiDiPartenza = LUOGHI_DI_PARTENZA;
  protected readonly valoriPriorita = PRIORITA;
  protected readonly trattamenti = TRATTAMENTI;
  protected readonly fondi = FONDI;
  protected readonly obblighiRientro = OBBLIGHI_RIENTRO;

  // --- parametri della rotta e stato della pagina
  readonly idMissione = signal<string | undefined>(undefined);
  readonly validazione = signal<string | undefined>(undefined);
  readonly modello = signal<OrdineForm>(ordineForm({}));
  /**
   * Campi scritti a mano dell'ordine (signal forms sul modello). Le regole dicono quando ogni campo
   * è bloccato.
   */
  protected readonly campi = form(this.modello, (f) => {
    for (const c of [f.destinazione, f.oggetto, f.partenzaDaAltro, f.note]) disabled(c, () => this.bloccato());
    disabled(f.distanzaDallaSede, () => this.bloccato());
    maxLength(f.partenzaDaAltro, 100);
    for (const c of [f.esercizioOriginaleObbligazione, f.pgObbligazione]) {
      min(c, 0);
      disabled(c, () => this.bloccatoContabile());
    }
    disabled(f.importoPresunto, () => this.disabilitaOrdineMissione() || this.nonInserito());
    disabled(f.cup, () => this.bloccatoCup());
    disabled(f.noteSegreteria, () => this.nonInserito());
    disabled(f.noteRespingi, () => this.noteRespingiBloccate());
  });
  readonly accountModel = signal<AccountUtente | null>(null);
  readonly showEsisteOrdineMissione = signal(false);
  readonly disabilitaOrdineMissione = signal(false);
  readonly isResponsabileGruppoMissione = signal(false);
  readonly showObbligoRientro = signal(false);
  /** Nuovo ordine compilato con la proposta dell'assistente: avviso da controllare prima di salvare. */
  readonly propostaAssistente = signal(false);
  readonly utenteAbilitatoValidareUo = signal<'S' | 'N'>('N');
  /** Gli ordini della UO vanno validati (datiUO.ordine_da_validare). */
  readonly valida = signal(false);
  readonly showResponsabile = signal(false);
  readonly disableResponsabileGruppo = signal(false);
  readonly cupDaSigla = signal(false);
  readonly duplica = signal<'S' | 'N'>('N');
  readonly idOrdineMissioneDaDuplicare = signal<number | null>(null);
  /** Dipendente da cui si parte per le nuove richieste (oggi del server). */
  private oggi: Date | undefined;
  /** Cambia a ogni sostituzione dell'intero modello (ricerche asincrone ormai superate). */
  private versioneModello = 0;
  private ultimaUoLavoro: string | null = null;

  // --- elenchi
  /** Ricerche SIGLA a cascata della parte contabile (comuni con il rimborso). */
  protected readonly contabile = new CatenaContabile({
    sigla: this.sigla,
    proxy: this.proxy,
    modello: () => this.modello(),
    aggiorna: (campi) => this.aggiorna(campi as Partial<Ordine>),
    campoCds: 'cdsSpesa',
    dopoUoUnica: (uo) => this.impostaGestioneResponsabileGruppo(uo),
  });
  readonly elencoResponsabiliGruppo = signal<Persona[]>([]);
  readonly elencoOrdiniMissione = signal<Ordine[] | null>(null);

  // --- mandato dell'anticipo
  private readonly mandato = new MandatoAnticipoOrdine({
    servizio: this.servizio,
    proxy: this.proxy,
    ui: this.ui,
    salvataggio: (inCorso) => this.session.setRootValue('salvataggio', inCorso),
    account: () => this.accountModel(),
    ordine: () => this.modello(),
    firmatoDefinitivo: () => this.isOrdineFirmatoDefinitivo(),
    utenteAbilitatoValidare: () => this.utenteAbilitatoValidareUo() === 'S',
    salvato: () => this.modifiche.salvate(),
  });
  readonly anticipoMandato = this.mandato.anticipo;
  /** Anno e numero del mandato (signal forms): seguono il mandato caricato e si modificano solo quando è modificabile. */
  protected readonly estremiMandato = linkedSignal(() => ({
    anno: this.anticipoMandato()?.anticipoAnnoMandato ?? null,
    numero: this.anticipoMandato()?.anticipoNumeroMandato ?? null,
  }));
  protected readonly campiMandato = form(this.estremiMandato, (f) => {
    disabled(f.anno, () => !this.mandatoModificabile());
    disabled(f.numero, () => !this.mandatoModificabile());
  });
  protected readonly numeroDa = numeroDa;
  readonly mandatoVerificato = this.mandato.verificato;
  readonly modalitaPagamentosMandato = this.mandato.modalitaPagamento;
  readonly bancheMandato = this.mandato.banche;

  // --- opzioni per i campi di ricerca
  protected readonly opzResponsabili = computed(() => this.elencoResponsabiliGruppo().map((p) => ({ valore: p.uid, testo: `${p.cognome} ${p.nome}` })));
  protected readonly opzDuplicabili = computed(() =>
    (this.elencoOrdiniMissione() ?? []).map((o) => ({
      valore: o.id as number,
      testo: `${o.anno} / ${o.numero} - Dal ${giorno(o.dataInizioMissione as string)} Al ${giorno(o.dataFineMissione as string)} - ${o.destinazione} - ${o.oggetto}`,
    })),
  );
  protected readonly opzModPag = computed(() => this.modalitaPagamentosMandato().map(opzioneModalitaPagamento));
  protected readonly opzBanche = computed(() => this.bancheMandato().map(opzioneBanca));

  // --- condizioni della vista
  protected readonly missioneEstera = computed(() => this.modello().tipoMissione === 'E');
  /** Campi bloccati in validazione o a ordine non modificabile. */
  protected readonly bloccato = computed(() => !!this.validazione() || this.disabilitaOrdineMissione());
  /** Campi della parte contabile: serve la UO e, se la UO valida gli ordini, un utente abilitato. */
  protected readonly bloccatoContabile = computed(
    () => !this.modello().uoSpesa || (this.utenteAbilitatoValidareUo() === 'N' && this.valida()) || this.disabilitaOrdineMissione(),
  );
  /**
   * Ordine gia' salvato e non piu' in stato "Inserito" (inviato in firma, confermato, definitivo, ...):
   * CUP, note per il direttore, presidenza e importo presunto restano in sola lettura.
   */
  readonly nonInserito = computed(() => {
    const stato = this.modello().stato;
    return !!stato && stato !== 'INS';
  });
  protected readonly bloccatoCup = computed(() => {
    const m = this.modello();
    const d = this.validazione() !== 'D';
    return this.nonInserito() || (this.disabilitaOrdineMissione() && d) || (!!m.statoFlussoApprovato && d) || this.cupDaSigla();
  });
  protected readonly bloccatoPresidenza = computed(() => {
    const d = this.validazione() !== 'D';
    return this.nonInserito() || (this.disabilitaOrdineMissione() && d) || (!!this.modello().statoFlussoApprovato && d);
  });
  protected readonly bloccatoGae = computed(() => {
    const m = this.modello();
    return (!!this.validazione() && !!m.gae) || this.contabile.elencoGae().length === 0 || !m.cdrSpesa || !m.uoSpesa || this.disabilitaOrdineMissione();
  });
  protected readonly mostraResponsabile = computed(() => this.showResponsabile() && this.modello().missioneGratuita !== 'S');
  protected readonly intestazione = computed(() => {
    const m = this.modello();
    return { numero: `${m.anno}/${m.numero}`, data: dataPerServer(m.dataInserimento) ?? '' };
  });
  protected readonly motivoFlusso = computed(() => {
    const m = this.modello();
    return !!m.commentoFlusso && m.stato === 'INS' && (m.statoFlusso === 'RUO' || m.statoFlusso === 'RUS');
  });
  protected readonly mostraNoteRespingi = computed(() => {
    const m = this.modello();
    return this.showEsisteOrdineMissione() && m.stato !== 'INS' && this.utenteAbilitatoValidareUo() === 'S' && !this.disabilitaOrdineMissione();
  });
  protected readonly noteRespingiBloccate = computed(() => {
    const m = this.modello();
    return (!(m.stato === 'CON' && m.statoFlusso === 'INS') && this.utenteAbilitatoValidareUo() === 'N') || this.disabilitaOrdineMissione();
  });
  protected readonly mostraConferma = computed(() => {
    const m = this.modello();
    const resp = this.isResponsabileGruppoMissione();
    return (
      ((!this.validazione() && resp) || !resp) &&
      this.showEsisteOrdineMissione() &&
      ((m.stato === 'INS' && (!this.showResponsabile() || m.missioneGratuita === 'S')) || (m.stato === 'INR' && resp)) &&
      !this.disabilitaOrdineMissione()
    );
  });
  protected readonly mostraInviaResponsabile = computed(() => {
    const m = this.modello();
    return (
      this.showEsisteOrdineMissione() && !this.disabilitaOrdineMissione() && this.showResponsabile() && m.missioneGratuita !== 'S' && m.stato === 'INS' && this.validazione() !== 'S'
    );
  });
  protected readonly mostraValida = this.mostraNoteRespingi;
  protected readonly mostraCompleta = computed(() => this.showEsisteOrdineMissione() && this.validazione() === 'D' && !this.disabilitaOrdineMissione());
  protected readonly mostraSalva = computed(() => {
    const m = this.modello();
    return (
      !this.disabilitaOrdineMissione() &&
      ((m.stato === 'CON' && this.utenteAbilitatoValidareUo() === 'S') || (m.stato === 'INR' && this.isResponsabileGruppoMissione()) || m.stato === 'INS' || !this.showEsisteOrdineMissione())
    );
  });
  protected readonly mostraStampa = computed(() => this.showEsisteOrdineMissione() && this.modello().stato === 'DEF');
  protected readonly mostraScarica = computed(() => this.showEsisteOrdineMissione() && this.modello().statoFlusso === 'APP');
  protected readonly mostraElimina = computed(() => this.showEsisteOrdineMissione() && this.modello().stato === 'INS' && !this.disabilitaOrdineMissione() && this.validazione() !== 'S');
  protected readonly mostraRespingiResponsabile = computed(
    () => this.showEsisteOrdineMissione() && !this.disabilitaOrdineMissione() && this.modello().stato === 'INR' && this.isResponsabileGruppoMissione(),
  );
  /** Allegati: modificabili se l'ordine e' aperto e non si e' in validazione. */
  protected readonly allegatiModificabili = computed(() => !this.disabilitaOrdineMissione() && (!this.validazione() || this.validazione() === 'N'));
  /** Etichetta e icona del pulsante di conferma (invio alla firma o alla validazione). */
  protected readonly confermaVaAValidazione = computed(() => this.utenteAbilitatoValidareUo() === 'N' && this.valida());
  protected readonly totaleSpese = computed(() => formattaEuro(this.modello().totaleSpesePresComplessivo));
  protected readonly gaeCup = computed(() => this.modello().gae);

  // --- mandato
  protected readonly isOrdineFirmatoDefinitivo = computed(() => this.modello().statoFlusso === 'APP' && this.modello().stato === 'DEF');
  protected readonly mostraSezioneMandato = this.mandato.visibile;
  protected readonly mandatoModificabile = this.mandato.modificabile;

  // --- modifiche non salvate e campi obbligatori
  private readonly modifiche = inject(ModificheService);
  /** Cresce a ogni tentativo di salvataggio: da li' in poi i campi obbligatori vuoti sono segnalati. */
  protected readonly tentativoSalvataggio = signal(0);
  /** Campi obbligatori vuoti (gli stessi che il server rifiuta), solo dopo un tentativo di salvataggio. */
  protected readonly erroriCampi = computed(() => (this.tentativoSalvataggio() ? this.campiObbligatori() : []));

  readonly linkStampa = computed(() => `api/rest/public/printOrdineMissione?idMissione=${this.modello().id}`);
  readonly linkScarica = computed(() => `api/rest/public/zipDocumentiOrdineMissione?idMissione=${this.modello().id}`);

  constructor() {
    // CUP da SIGLA: se la GAE ne ha uno solo si imposta e il campo si disabilita, altrimenti resta modificabile
    effect(() => {
      const gae = this.gaeCup();
      untracked(() => this.aggiornaCup(gae));
    });
    // il terzo del mandato si cerca quando e' noto il dipendente (watch su accountModel)
    effect(() => {
      this.accountModel();
      untracked(() => this.mandato.caricaTerzo());
    });
  }

  ngOnInit(): void {
    if (!this.session.account()) return;
    const params = this.session.routeParams();
    this.idMissione.set(params['idMissione']);
    this.validazione.set(params['validazione']);
    this.session.storageSet('accountWork', null);
    if (this.idMissione() !== undefined && this.idMissione() !== '') {
      this.caricaEsistente(this.idMissione()!);
    }
    // altrimenti il dipendente lo sceglie app-utente-lavoro (o e' l'utente collegato): vedi onUtente
  }

  // ===================== dipendente (inserimento)

  /** Dipendente scelto da app-utente-lavoro; null quando si cambia la UO (reloadUoWork). */
  onUtente(account: AccountUtente | null): void {
    if (!account) {
      this.accountModel.set(null);
      this.session.storageSet('accountWork', null);
      this.versioneModello++;
      this.modello.set(ordineForm({}));
      return;
    }
    this.accountModel.set(account);
    this.session.storageSet('accountWork', account);
    this.inizializzaFormPerInserimento(account, true);
  }

  /** Scelta della UO per l'utente speciale: dati della UO e abilitazione alla validazione (reloadUoWork). */
  onSceltaUtente(uo: string | null): void {
    if (!uo || uo === this.ultimaUoLavoro) return;
    this.ultimaUoLavoro = uo;
    this.getDatiUo(uo);
    this.gestioneUtenteAbilitatoValidare(uo);
  }

  private inizializzaFormPerInserimento(account: AccountUtente, restStart: boolean): void {
    const a = account as Record<string, unknown> & AccountUtente;
    const m: Ordine = {
      tipoMissione: 'I',
      priorita: '1',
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
    if (a['codice_uo'] === 'ZZZZZZ') {
      this.ui.message('Non è possibile creare un nuovo Ordine di Missione, in quanto non risulta nessuna afferenza valida!');
      location.hash = '#/';
    }
    m['uid'] = a.login;
    const proposta = this.assistente.prendiProposta(a.login);
    if (proposta) Object.assign(m, campiProposta(proposta));
    this.propostaAssistente.set(!!proposta);
    this.versioneModello++;
    this.modello.set(ordineForm(m));
    void this.dateService.today().then((oggi) => {
      if (!oggi) return;
      this.oggi = oggi;
      this.modello.update((x) => ({ ...x, dataInserimento: oggi, anno: oggi.getFullYear() }));
      this.showObbligoRientro.set(false);
      this.disabilitaOrdineMissione.set(false);
      if (restStart) this.serviziRestInizialiInserimento();
    });
  }

  private serviziRestInizialiInserimento(): void {
    const m = this.modello();
    this.contabile.caricaNazioni();
    this.contabile.caricaCds(m.anno!, m['cdsRich'] as string);
    this.reloadCds(m['cdsRich'] as string);
    this.restCapitoli(m.anno!, m.presidente);
    this.contabile.caricaCdsCompetenza(m.anno!);
  }

  // ===================== ordine esistente

  private caricaEsistente(id: string): void {
    this.servizio.get(id).subscribe((model) => {
      if (!model) return;
      const account = this.session.account()!;
      if (model.uid === account.login) {
        this.accountModel.set(account);
        this.session.storageSet('accountWork', account);
      } else {
        void this.proxy.getPerson(model.uid!).then((persona) => {
          if (persona) {
            this.accountModel.set(persona);
            this.session.storageSet('accountWork', persona);
          }
        });
      }
      this.contabile.caricaNazioni();
      this.contabile.caricaCds(model.anno!, model.cdsSpesa);
      this.contabile.caricaCdsCompetenza(model.anno!);
      this.contabile.caricaUo(model.anno!, model.cdsSpesa, model.uoSpesa);
      this.contabile.caricaUoCompetenza(model.anno!, model.cdsCompetenza, model.uoCompetenza);
      this.contabile.caricaCdr(model.uoSpesa, 'S');
      this.contabile.caricaGae(model.anno!, model.pgProgetto, model.cdrSpesa, model.uoSpesa);
      this.contabile.caricaModulo(model.anno!, model.uoSpesa, model.pgProgetto);
      this.restCapitoli(model.anno!, model.presidente);
      this.sostituisciModello(model);
      this.inizializzaFormPerModifica();
      this.gestioneUtenteAbilitatoValidare(model.uoSpesa);
      this.getDatiUo(model.uoSpesa);
      this.mandato.carica();
    });
  }

  private sostituisciModello(m: Ordine): void {
    this.versioneModello++;
    this.modello.set(ordineForm(conDate(m)));
  }

  private impostaDisabilitaOrdineMissione(): boolean {
    const m = this.modello();
    const login = this.session.account()!.login;
    return (
      (m.stato === 'INR' && m.responsabileGruppo != login) ||
      m.stato === 'DEF' ||
      m.stato === 'ANC' ||
      m.statoFlusso === 'APP' ||
      m.stato === 'ANA' ||
      m.stato === 'ANN' ||
      (m.stato === 'CON' && (m.statoFlusso === 'INV' || m.statoFlusso === 'FPF' || m.statoFlusso === 'APP'))
    );
  }

  private inizializzaFormPerModifica(): void {
    this.showEsisteOrdineMissione.set(true);
    if (this.validazione() === 'S') this.imposta('daValidazione', 'S');
    const m = this.modello();
    if (m.uoSpesa) {
      this.impostaGestioneResponsabileGruppo(m.uoSpesa);
      if (m.responsabileGruppo && this.session.account()!.login === m.responsabileGruppo) this.isResponsabileGruppoMissione.set(true);
    }
    this.disabilitaOrdineMissione.set(this.impostaDisabilitaOrdineMissione());
    this.dateInizioFineDiverse();
  }

  // ===================== modello

  imposta<K extends keyof Ordine>(campo: K, valore: Ordine[K]): void {
    this.aggiorna({ [campo]: valore } as Partial<Ordine>);
  }

  /** Cambia dei campi dell'ordine; quelli del form restano sempre valorizzati (un testo null diventa vuoto). */
  private aggiorna(patch: Partial<Ordine>): void {
    this.modello.update((m) => ordineForm({ ...m, ...patch }));
  }

  private get anno(): number {
    return this.modello().anno!;
  }

  onChangeTipoMissione(): void {
    if (this.modello().tipoMissione === 'E') {
      this.aggiorna({ trattamento: 'R' });
    } else {
      this.aggiorna({ trattamento: null, nazione: null });
    }
  }

  onChangePartenzaDa(): void {
    if (this.modello().partenzaDa !== 'A') this.aggiorna({ partenzaDaAltro: null });
  }

  private dateInizioFineDiverse(): void {
    const m = this.modello();
    const inizio = m.dataInizioMissione;
    const fine = m.dataFineMissione;
    this.showObbligoRientro.set(!!inizio && !!fine && giorno(inizio as Date) !== giorno(fine as Date));
  }

  onChangeDateInizioFine(): void {
    this.dateInizioFineDiverse();
  }

  onDataInizio(d: Date): void {
    this.aggiorna({ dataInizioMissione: d });
  }

  onDataFine(d: Date): void {
    this.aggiorna({ dataFineMissione: d });
  }

  // ===================== ricerche SIGLA a cascata

  /** Voci di bilancio dell'ordine (anche per la presidenza); in errore l'elenco si svuota. */
  restCapitoli(anno: number, presidente: string | undefined): void {
    this.contabile.caricaVoci(this.sigla.voci(anno, presidente), true);
  }

  /** Click sul campo della voce: l'elenco viene riletto. */
  ricaricaVoci(): void {
    const m = this.modello();
    if (m.anno) this.restCapitoli(m.anno, m.presidente);
  }

  private aggiornaCup(gae: string | null | undefined): void {
    const m = this.modello();
    if (this.cupDaSigla()) {
      this.aggiorna({ cup: null });
      this.cupDaSigla.set(false);
    }
    if (!gae || !m.cdrSpesa) return;
    const versione = this.versioneModello;
    this.sigla.cup(m.cdrSpesa, gae).subscribe((cup) => {
      // CUP trovato (uno solo): sostituisce anche uno scritto a mano; con piu' CUP non se ne sceglie uno a caso
      if (this.versioneModello === versione && this.modello().gae === gae && cup.length === 1) {
        this.aggiorna({ cup: cup[0] });
        this.cupDaSigla.set(true);
      }
    });
  }

  // ===================== azioni sui campi della parte contabile

  private annullaGae(): void {
    this.aggiorna({ gae: null });
  }
  private annullaModulo(): void {
    this.annullaGae();
    this.aggiorna({ pgProgetto: null });
  }
  private annullaCdr(): void {
    this.annullaModulo();
    this.aggiorna({ cdrSpesa: null });
  }
  private annullaUo(): void {
    this.annullaCdr();
    this.aggiorna({ uoSpesa: null, responsabileGruppo: null });
    this.showResponsabile.set(false);
  }

  reloadCds(cds: string | null | undefined): void {
    this.annullaUo();
    this.contabile.caricaUo(this.anno, cds, this.modello()['uoRich'] as string);
  }

  reloadUo(uo: string): void {
    this.getDatiUo(uo);
    this.gestioneUtenteAbilitatoValidare(uo);
    this.annullaCdr();
    this.impostaGestioneResponsabileGruppo(uo);
    this.contabile.caricaCdr(uo, 'N');
  }

  reloadCdr(cdr: string): void {
    this.annullaModulo();
    const m = this.modello();
    this.contabile.caricaGae(this.anno, null, cdr, m.uoSpesa);
    this.contabile.caricaModulo(this.anno, m.uoSpesa, m.pgProgetto);
  }

  /** Cambio del CDS di competenza: se lo si toglie, si toglie anche la UO di competenza (e il suo elenco). */
  onCdsCompetenza(cds: string | number | null): void {
    this.imposta('cdsCompetenza', cds == null || cds === '' ? null : String(cds));
    if (!cds) {
      this.aggiorna({ uoCompetenza: null });
      this.contabile.svuotaUoCompetenza();
    }
  }

  reloadCdsCompetenza(cds: string): void {
    this.contabile.cambiaCdsCompetenza(this.anno, cds);
  }

  private impostaGestioneResponsabileGruppo(uo: string): void {
    this.servizio.datiIstituto(uo, this.anno).subscribe((dati) => {
      if (dati.gestioneRespModulo != null && dati.gestioneRespModulo === 'S') {
        this.getRestForResponsabileGruppo(uo);
        this.showResponsabile.set(true);
      } else {
        this.showResponsabile.set(false);
        this.aggiorna({ responsabileGruppo: null });
      }
    });
  }

  private getRestForResponsabileGruppo(uo: string): void {
    this.disableResponsabileGruppo.set(true);
    void this.proxy.getPersonsForCds(this.modello().cdsSpesa, uo, false, true).then((persone) => {
      if (persone) {
        this.elencoResponsabiliGruppo.set(persone);
        this.disableResponsabileGruppo.set(false);
      }
    });
  }

  private gestioneUtenteAbilitatoValidare(uo: string | null | undefined): void {
    this.utenteAbilitatoValidareUo.set(validaPerUo(this.session.account(), uo) ? 'S' : 'N');
  }

  private getDatiUo(uo: string | null | undefined): void {
    if (!uo) return;
    this.servizio.datiUo(uo.replace('.', '')).subscribe((dati) => this.valida.set(dati.ordine_da_validare === 'S'));
  }

  cambioPresidenza(presidenza: string): void {
    if (presidenza === 'S') {
      this.ui.message('Questa opzione selezionata indica che la missione è per conto della presidenza del ISS');
      const voce = this.modello().voce;
      if (voce) {
        const trovata = this.contabile.elencoVoci().some((v) => v.cd_elemento_voce === voce && v.fl_missioni_presidenza === true);
        if (!trovata) this.aggiorna({ voce: '' });
      }
    }
    this.restCapitoli(this.anno, presidenza);
  }

  // ===================== duplicazione

  onChangeDuplica(duplica: 'S' | 'N'): void {
    this.duplica.set(duplica);
    if (duplica === 'S') {
      const work = this.session.storageGet<AccountUtente>('accountWork');
      this.servizio.daDuplicare(work!.login).subscribe((lista) => this.elencoOrdiniMissione.set(lista));
    } else {
      const account = this.session.account()!;
      this.accountModel.set(account);
      this.session.storageSet('accountWork', account);
      this.inizializzaFormPerInserimento(account, true);
    }
  }

  reloadOrdineMissione(id: number): void {
    const scelto = (this.elencoOrdiniMissione() ?? []).find((o) => o.id === id);
    if (!scelto) return;
    const oggi = this.oggi!;
    this.gestioneUtenteAbilitatoValidare(scelto.uoSpesa);
    this.aggiorna({
      dataInserimento: oggi,
      anno: oggi.getFullYear(),
      priorita: scelto.priorita,
      oggetto: scelto.oggetto,
      destinazione: scelto.destinazione,
      nazione: scelto.nazione,
      tipoMissione: scelto.tipoMissione,
      trattamento: scelto.trattamento,
      // richiedenti e delegati: voce di bilancio vuota (flag di validazione ricalcolati per la UO copiata)
      voce: this.utenteAbilitatoValidareUo() === 'S' ? scelto.voce : null,
      gae: scelto.gae,
      cdsSpesa: scelto.cdsSpesa,
      uoSpesa: scelto.uoSpesa,
      cdrSpesa: scelto.cdrSpesa,
      cdsCompetenza: scelto.cdsCompetenza,
      uoCompetenza: scelto.uoCompetenza,
      pgProgetto: scelto.pgProgetto,
      utilizzoAutoNoleggio: scelto.utilizzoAutoNoleggio,
      utilizzoAutoPropria: scelto.utilizzoAutoPropria,
      richiestaAnticipo: scelto.richiestaAnticipo,
      utilizzoTaxi: scelto.utilizzoTaxi,
      noteUtilizzoTaxiNoleggio: scelto.noteUtilizzoTaxiNoleggio,
      partenzaDa: scelto.partenzaDa,
      importoPresunto: scelto.importoPresunto,
      missioneGratuita: scelto.missioneGratuita,
      cup: scelto.cup,
      presidente: scelto.presidente,
    });
    const m = this.modello();
    if (m.uoSpesa) {
      this.getDatiUo(m.uoSpesa);
      this.contabile.caricaUo(m.anno!, m.cdsSpesa, m.uoSpesa);
      this.contabile.caricaGae(m.anno!, m.pgProgetto, m.cdrSpesa, m.uoSpesa);
      this.contabile.caricaModulo(m.anno!, m.uoSpesa, m.pgProgetto);
    }
    if (m.cdsCompetenza) this.contabile.caricaCdsCompetenza(m.anno!);
    if (m.uoCompetenza) this.contabile.caricaUoCompetenza(m.anno!, m.cdsCompetenza, m.uoCompetenza);
    if (m.cdrSpesa) this.contabile.caricaCdr(m.uoSpesa, 'S');
  }

  // ===================== modifiche non salvate e campi obbligatori

  /** Dati salvati o scartati di proposito: uscendo non si chiede conferma e gli errori spariscono. */
  private salvato(): void {
    this.modifiche.salvate();
    this.tentativoSalvataggio.set(0);
  }

  /** Errore da mostrare sotto il campo con quel data-testid. */
  protected errore(testid: string): string | null {
    return erroreDi(this.erroriCampi(), perTestid(testid));
  }

  /** Campi obbligatori che l'utente puo' valorizzare in questa pagina (controlloDatiObbligatoriDaGUI sul server). */
  /** Voci dell'indice delle sezioni, con i campi obbligatori vuoti di ciascuna (solo se l'ordine si puo' modificare). */
  /**
   * Documento firmato: approvato e definitivo, anche se dopo e' stato annullato (l'annullamento parte sempre da un
   * documento definitivo). Confermato o inviato in firma non basta: l'indice e' tutto in verde solo da qui in poi.
   */
  protected readonly documentoCompleto = computed(() => ['DEF', 'ANN', 'ANA', 'ANC'].includes(this.modello().stato ?? ''));

  protected readonly vociIndice = computed<VoceIndice[]>(() => {
    // i campi si contano in ogni stato: la spunta verde c'e' appena quelli obbligatori della sezione sono compilati.
    // Nel documento non modificabile un campo vuoto non si puo' piu' correggere: niente conteggio, resta il punto grigio
    const n = mancantiPerSezione(this.campiObbligatori(true), SEZIONI_ORDINE);
    const modificabile = !this.bloccato();
    const voci: VoceIndice[] = [
      { id: 'sezione-dati', titolo: 'missione.form.box-dati', mancanti: mancantiVoce(n['sezione-dati'], modificabile) },
      { id: 'sezione-spese', titolo: 'missione.form.box-dati-fin', mancanti: mancantiVoce(n['sezione-spese'], modificabile) },
    ];
    if (this.mostraSezioneMandato()) voci.push({ id: 'sezione-mandato', titolo: 'ordine-missione.mandato.titolo-mandato-anticipo' });
    if (this.showEsisteOrdineMissione()) voci.push({ id: 'sezione-aggiuntive', titolo: 'missione.form.box-add-auth' });
    if (this.modello().id) voci.push({ id: 'sezione-allegati', titolo: 'indice-sezioni.allegati' });
    return voci;
  });

  /** Campi obbligatori vuoti. Con `ancheBloccati` si guardano anche nel documento non modificabile (indice delle sezioni). */
  private campiObbligatori(ancheBloccati = false) {
    const m = this.modello();
    const t = (chiave: string) => this.translate.instant(chiave) as string;
    const modificabile = ancheBloccati || !this.bloccato();
    return campiObbligatoriMancanti(
      [
        { campo: perTestid('nazione'), etichetta: t('missione.form.nazione'), valore: m.nazione, attivo: modificabile && this.missioneEstera() },
        { campo: perTestid('destinazione'), etichetta: t('missione.form.destinazione-obbligatoria'), valore: m.destinazione, attivo: modificabile },
        { campo: perTestid('oggetto'), etichetta: t('missione.form.oggetto-obbligatorio'), valore: m.oggetto, attivo: modificabile },
        { campo: perTestid('partenza'), etichetta: t('ordine-missione.form.partenza'), valore: m.partenzaDa, attivo: modificabile },
        { campo: perTestid('partenza-altro'), etichetta: t('ordine-missione.form.partenza-da-altro'), valore: m.partenzaDaAltro, attivo: modificabile && m.partenzaDa === 'A' },
        { campo: perTestid('data-inizio'), etichetta: t('ordine-missione.form.data-inizio-obbligatoria'), valore: m.dataInizioMissione, attivo: modificabile },
        { campo: perTestid('data-fine'), etichetta: t('ordine-missione.form.data-fine-obbligatoria'), valore: m.dataFineMissione, attivo: modificabile },
        { campo: perTestid('obbligo-rientro'), etichetta: t('ordine-missione.form.obbligo-rientro'), valore: m.obbligoRientro, attivo: modificabile && this.showObbligoRientro() },
        { campo: perTestid('cds-spesa'), etichetta: t('missione.form.cds-spesa'), valore: m.cdsSpesa, attivo: modificabile },
        { campo: perTestid('uo-spesa'), etichetta: t('missione.form.uo-spesa'), valore: m.uoSpesa, attivo: modificabile },
        { campo: perTestid('cdr-spesa'), etichetta: t('missione.form.cdr-spesa'), valore: m.cdrSpesa, attivo: modificabile },
        { campo: perTestid('gae'), etichetta: t('missione.form.gae'), valore: m.gae, attivo: modificabile },
        {
          campo: perTestid('importo-presunto'),
          etichetta: t('ordine-missione.form.importo-presunto'),
          valore: m.importoPresunto,
          attivo: m.missioneGratuita !== 'S' && (ancheBloccati || !this.disabilitaOrdineMissione()) && !this.nonInserito(),
        },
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

  private testoOrdine(): string {
    const m = this.modello();
    return `Numero: ${m.numero} del ${dataPerServer(m.dataInserimento)}`;
  }

  confirmDelete(): void {
    this.ui.confirmCRUD(`Confermi l'eliminazione dell'Ordine di Missione ${this.testoOrdine()}?`, () => this.eliminaOrdine());
  }

  confirm(): void {
    if (!this.obbligatoriCompleti()) return;
    this.ui.confirmCRUD(
      `Si sta per confermare l'Ordine di Missione ${this.testoOrdine()}. L'operazione avvierà il processo di autorizzazione e l'ordine non sarà più modificabile. Si desidera Continuare?`,
      () => this.azione('confirm', "Ordine di Missione confermato e inviato all'approvazione.", (d) => this.dopoConferma(d)),
    );
  }

  sendToManagerOrdineMissione(): void {
    if (!this.obbligatoriCompleti()) return;
    const m = this.modello();
    if (m.responsabileGruppo) {
      if (m.responsabileGruppo === m.uid) {
        this.confirm();
      } else {
        this.ui.confirmCRUD(
          `Si sta per inviare al responsabile del gruppo l'Ordine di Missione ${this.testoOrdine()}. L'ordine non sarà più modificabile. Si desidera Continuare?`,
          () => this.azione('send_to_manager', 'Ordine di Missione inviato al responsabile del gruppo.', (d) => this.dopoModifica(d, false)),
        );
      }
    } else {
      this.ui.error('Valorizzare il responsabile del gruppo');
    }
  }

  validateOrdineMissione(): void {
    this.azione('confirm_validate', "Ordine di Missione confermato e inviato all'approvazione.", (d) => this.dopoModifica(d, true));
  }

  ritornaMittenteOrdineMissione(): void {
    this.azione('return_sender', 'Ordine di Missione respinto al mittente.', (d) => this.dopoModifica(d, true));
  }

  finalizeOrdineMissione(): void {
    this.azione('finalize', 'Ordine di Missione Completato.', (d) => this.dopoModifica(d, false));
  }

  private dopoConferma(dati: Ordine): void {
    this.salvato();
    this.sostituisciModello(dati);
    this.disabilitaOrdineMissione.set(this.impostaDisabilitaOrdineMissione());
    location.hash = '#/';
  }

  private dopoModifica(dati: Ordine, vaAllaHome: boolean): void {
    this.salvato();
    this.sostituisciModello(dati);
    this.inizializzaFormPerModifica();
    if (vaAllaHome) location.hash = '#/';
  }

  /** Invio dell'ordine con una delle azioni del servizio, poi rilettura dell'ordine. */
  private azione(azione: AzioneOrdine, messaggio: string, dopo: (dati: Ordine) => void): void {
    this.session.setRootValue('salvataggio', true);
    this.servizio.salva(azione, this.modello()).subscribe({
      next: () => {
        this.session.setRootValue('salvataggio', false);
        this.ui.ok_message(messaggio);
        this.servizio.get(this.modello().id!).subscribe((dati) => {
          if (dati) dopo(dati);
        });
      },
      error: () => this.session.setRootValue('salvataggio', false),
    });
  }

  private eliminaOrdine(): void {
    this.session.setRootValue('salvataggio', true);
    this.servizio.elimina(this.modello().id!).subscribe({
      next: () => {
        this.session.setRootValue('salvataggio', false);
        this.salvato();
        this.idMissione.set(undefined);
        this.versioneModello++;
        this.modello.set(ordineForm({}));
        this.inizializzaFormPerInserimento(this.session.account()!, false);
        location.hash = '#/';
      },
      error: () => this.session.setRootValue('salvataggio', false),
    });
  }

  save(): void {
    if (!this.obbligatoriCompleti()) return;
    const m = this.modello();
    this.session.setRootValue('salvataggio', true);
    if (m.id !== undefined && (m.id as unknown) !== '') {
      const autoPropria = m.utilizzoAutoPropria;
      const anticipo = m.richiestaAnticipo;
      this.servizio.salva('modify', m).subscribe({
        next: (valore) => {
          this.session.setRootValue('salvataggio', false);
          this.salvato();
          this.modifiche.segnaSalvataggio(`ordine-${valore.id}`);
          this.sostituisciModello(valore);
          this.aggiorna({ utilizzoAutoPropria: autoPropria, richiestaAnticipo: anticipo });
          this.disabilitaOrdineMissione.set(this.impostaDisabilitaOrdineMissione());
          this.ui.ok_message('Ordine Missione modificata in bozza con successo');
        },
        error: () => this.session.setRootValue('salvataggio', false),
      });
    } else {
      this.servizio.add(m).subscribe({
        next: (valore) => {
          this.session.setRootValue('salvataggio', false);
          this.salvato();
          this.modifiche.segnaSalvataggio(`ordine-${valore.id}`);
          this.sostituisciModello(valore);
          this.inizializzaFormPerModifica();
          this.ui.ok_message('Ordine Missione salvata in bozza con successo');
          sostituisciIndirizzo(`#/ordine-missione/${valore.id}`);
        },
        error: () => this.session.setRootValue('salvataggio', false),
      });
    }
  }

  // ===================== navigazione

  previousPage(): void {
    this.statoElenco.chiudiDocumento('statoElencoOrdiniMissione');
  }

  goMezzo(mezzo: Mezzo): void {
    const id = this.modello().id;
    if (!id) {
      this.ui.error(MEZZI[mezzo].errore);
      return;
    }
    const v = this.validazione();
    const modalita = v ? v : this.disabilitaOrdineMissione() ? 'D' : 'N';
    location.hash = `#/ordine-missione/${MEZZI[mezzo].rotta}/${id}/${modalita}`;
  }

  goDettagliSpesaPresunta(): void {
    const m = this.modello();
    if (!m.id) {
      this.ui.error("Per poter inserire i dati di dettaglio delle spese è necessario prima salvare l'ordine missione");
      return;
    }
    // nell'ordine non esistono le date di imbarco/sbarco (solo nel rimborso): si usano sempre le date della missione
    if (!m.dataInizioMissione || !m.dataFineMissione) {
      this.ui.error('Valorizzare le date inizio e fine missione.');
      return;
    }
    const v = this.validazione();
    const modalita = v ? v : 'N';
    // date senza parentesi nell'indirizzo (il router di Angular le legge come uscite secondarie)
    location.hash = `#/ordine-missione/ordine-missione-dettagli/${m.id}/${modalita}/${dataOraLocale(m.dataInizioMissione as string | Date)}/${dataOraLocale(m.dataFineMissione as string | Date)}`;
  }

  // ===================== mandato dell'anticipo (MandatoAnticipoOrdine)

  impostaMandato(patch: Partial<AnticipoMandato>): void {
    this.mandato.imposta(patch);
  }
  onChangeModpagMandato(modpag: string | null): void {
    this.mandato.cambiaModalitaPagamento(modpag);
  }
  onChangeBancaMandato(pgBanca: number | null): void {
    this.mandato.cambiaBanca(pgBanca);
  }
  onChangeEstremiMandato(patch: Partial<AnticipoMandato>): void {
    this.mandato.cambiaEstremi(patch);
  }
  verificaMandatoAnticipo(): void {
    this.mandato.verifica();
  }
  salvaMandato(): void {
    this.mandato.salva();
  }
}

/** Campi del nuovo ordine dalla proposta dell'assistente (date "AAAA-MM-GGTHH:MM" nell'ora locale). */
export function campiProposta(p: PropostaOrdine): Partial<Ordine> {
  const data = (v?: string): Date | null => {
    const r = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v ?? '');
    return r ? new Date(+r[1], +r[2] - 1, +r[3], +r[4], +r[5]) : null;
  };
  const campi: Partial<Ordine> = {};
  if (p['tipoMissione'] === 'I' || p['tipoMissione'] === 'E') campi.tipoMissione = p['tipoMissione'];
  if (campi.tipoMissione === 'E') campi['trattamento'] = 'R';
  if (p['destinazione']) campi.destinazione = p['destinazione'];
  if (p['oggetto']) campi.oggetto = p['oggetto'];
  if (p['note']) campi.note = p['note'];
  const inizio = data(p['dataInizioMissione']);
  const fine = data(p['dataFineMissione']);
  if (inizio) campi.dataInizioMissione = inizio;
  if (fine) campi.dataFineMissione = fine;
  return campi;
}
