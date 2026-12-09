import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, OnInit, signal, untracked } from '@angular/core';
import { disabled, form, FormField, maxLength, min } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { IntestazioneDocumentoComponent } from '../../../shared/stato-documento/intestazione-documento.component';
import { TranslatePipe } from '@ngx-translate/core';

import { DateService, dataOraLocale } from '../../../core/date/date-utils.service';
import { StatoElencoService, sostituisciIndirizzo } from '../../../core/elenchi/stato-elenco.service';
import { AccountUtente, BancaTerzo, ModalitaPagamento, Persona, UnitaOrganizzativa } from '../../../core/modelli/modelli';
import { ProxyService } from '../../../core/proxy/proxy.service';
import { SessioneAppService } from '../../../core/sessione/sessione-app.service';
import { UiService } from '../../../core/ui/ui.service';
import { AllegatiOrdineComponent } from '../../../shared/allegati-ordine/allegati-ordine.component';
import { InfoAccountComponent } from '../../../shared/info-account/info-account.component';
import { IntervalloDateOraComponent } from '../../../shared/intervallo-date-ora/intervallo-date-ora.component';
import { OpzioneRicerca, RicercaSelectComponent } from '../../../shared/ricerca-select/ricerca-select.component';
import { UtenteLavoroComponent } from '../../../shared/utente-lavoro/utente-lavoro.component';
import { formatoData, uoSpeciale } from '../../annullamenti/annullamento-base';
import { CronologiaOrdineComponent } from './cronologia.component';
import { ImpegnoInfoComponent } from './impegno-info.component';
import { AnticipoMandato, AzioneOrdine, dataPerServer, Ordine, OrdineForm, ordineForm, OrdineMissioneService } from './ordine-missione.service';
import { numeroDa } from '../../../shared/form/eventi';
import { Cdr, Cds, Gae, Modulo, Nazione, SiglaOrdineService, Voce } from './sigla-ordine.service';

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
@Component({
  selector: 'app-ordine-missione',
  imports: [IntestazioneDocumentoComponent, MatIconModule,
    FormField,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTooltipModule,
    TranslatePipe,
    AllegatiOrdineComponent,
    CronologiaOrdineComponent,
    ImpegnoInfoComponent,
    InfoAccountComponent,
    IntervalloDateOraComponent,
    RicercaSelectComponent,
    UtenteLavoroComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ordine-missione.component.html',
  styleUrls: ['../../../shared/elenco/sezione.scss', './ordine-missione.component.scss'],
})
export class OrdineMissioneComponent implements OnInit {
  private readonly servizio = inject(OrdineMissioneService);
  private readonly sigla = inject(SiglaOrdineService);
  private readonly session = inject(SessioneAppService);
  private readonly ui = inject(UiService);
  private readonly proxy = inject(ProxyService);
  private readonly dateService = inject(DateService);
  private readonly statoElenco = inject(StatoElencoService);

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
  readonly utenteAbilitatoValidareUo = signal<'S' | 'N'>('N');
  /** Gli ordini della UO vanno validati (datiUO.ordine_da_validare). */
  readonly valida = signal(false);
  readonly showResponsabile = signal(false);
  readonly disableResponsabileGruppo = signal(false);
  readonly workingRestGae = signal(false);
  readonly cupDaSigla = signal(false);
  readonly duplica = signal<'S' | 'N'>('N');
  readonly idOrdineMissioneDaDuplicare = signal<number | null>(null);
  /** Dipendente da cui si parte per le nuove richieste (oggi del server). */
  private oggi: Date | undefined;
  /** Cambia a ogni sostituzione dell'intero modello (ricerche asincrone ormai superate). */
  private versioneModello = 0;
  private ultimaUoLavoro: string | null = null;

  // --- elenchi
  readonly elencoCds = signal<Cds[]>([]);
  readonly elencoCdsCompetenza = signal<Cds[]>([]);
  readonly nazioni = signal<Nazione[]>([]);
  readonly elencoUo = signal<UnitaOrganizzativa[]>([]);
  /** null finche' non viene caricato (il campo si mostra solo con l'elenco valorizzato). */
  readonly elencoUoCompetenza = signal<UnitaOrganizzativa[] | null>(null);
  readonly elencoCdr = signal<Cdr[]>([]);
  readonly elencoModuli = signal<Modulo[]>([]);
  readonly elencoGae = signal<Gae[]>([]);
  readonly elencoVoci = signal<Voce[]>([]);
  readonly elencoResponsabiliGruppo = signal<Persona[]>([]);
  readonly elencoOrdiniMissione = signal<Ordine[] | null>(null);

  // --- mandato dell'anticipo
  readonly anticipoMandato = signal<AnticipoMandato | null>(null);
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
  readonly mandatoVerificato = signal(false);
  readonly terzoSiglaMandato = signal<{ cd_terzo: number } | null>(null);
  readonly modalitaPagamentosMandato = signal<ModalitaPagamento[]>([]);
  readonly bancheMandato = signal<BancaTerzo[]>([]);

  // --- opzioni per i campi di ricerca
  protected readonly opzCds = computed<OpzioneRicerca[]>(() => this.elencoCds().map((c) => ({ valore: c.cd_proprio_unita, testo: `${c.cd_proprio_unita} ${c.ds_unita_organizzativa}` })));
  protected readonly opzCdsCompetenza = computed<OpzioneRicerca[]>(() =>
    this.elencoCdsCompetenza().map((c) => ({ valore: c.cd_proprio_unita, testo: `${c.cd_proprio_unita} ${c.ds_unita_organizzativa}` })),
  );
  protected readonly opzNazioni = computed<OpzioneRicerca[]>(() => this.nazioni().map((n) => ({ valore: n.pg_nazione, testo: n.ds_nazione })));
  protected readonly opzUo = computed<OpzioneRicerca[]>(() => this.elencoUo().map((u) => ({ valore: u.cd_unita_organizzativa, testo: `${u.cd_unita_organizzativa} ${u.ds_unita_organizzativa}` })));
  protected readonly opzUoCompetenza = computed<OpzioneRicerca[]>(() =>
    (this.elencoUoCompetenza() ?? []).map((u) => ({ valore: u.cd_unita_organizzativa, testo: `${u.cd_unita_organizzativa} ${u.ds_unita_organizzativa}` })),
  );
  protected readonly opzCdr = computed<OpzioneRicerca[]>(() => this.elencoCdr().map((c) => ({ valore: c.cd_centro_responsabilita, testo: `${c.cd_centro_responsabilita} ${c.ds_cdr}` })));
  protected readonly opzGae = computed<OpzioneRicerca[]>(() => this.elencoGae().map((g) => ({ valore: g.cd_linea_attivita, testo: `${g.cd_linea_attivita} ${g.ds_linea_attivita}` })));
  protected readonly opzVoci = computed<OpzioneRicerca[]>(() => this.elencoVoci().map((v) => ({ valore: v.cd_elemento_voce, testo: `${v.cd_elemento_voce} ${v.ds_elemento_voce}` })));
  protected readonly opzResponsabili = computed<OpzioneRicerca[]>(() => this.elencoResponsabiliGruppo().map((p) => ({ valore: p.uid, testo: `${p.cognome} ${p.nome}` })));
  protected readonly opzDuplicabili = computed<OpzioneRicerca[]>(() =>
    (this.elencoOrdiniMissione() ?? []).map((o) => ({
      valore: o.id as number,
      testo: `${o.anno} / ${o.numero} - Dal ${giorno(o.dataInizioMissione as string)} Al ${giorno(o.dataFineMissione as string)} - ${o.destinazione} - ${o.oggetto}`,
    })),
  );
  protected readonly opzModPag = computed<OpzioneRicerca[]>(() => this.modalitaPagamentosMandato().map((m) => ({ valore: m.cd_modalita_pag, testo: m.ds_modalita_pag })));
  protected readonly opzBanche = computed<OpzioneRicerca[]>(() =>
    this.bancheMandato().map((b) => ({ valore: b.pg_banca, testo: `${b.ds_abicab} ${b.numero_conto} ${b.codice_iban}` })),
  );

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
    return (!!this.validazione() && !!m.gae) || this.elencoGae().length === 0 || !m.cdrSpesa || !m.uoSpesa || this.disabilitaOrdineMissione();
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
  protected readonly totaleSpese = computed(() => (Number(this.modello().totaleSpesePresComplessivo) || 0).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }));
  protected readonly gaeCup = computed(() => this.modello().gae);

  // --- mandato
  protected readonly isOrdineFirmatoDefinitivo = computed(() => this.modello().statoFlusso === 'APP' && this.modello().stato === 'DEF');
  protected readonly mostraSezioneMandato = computed(() => !!this.anticipoMandato() && this.isOrdineFirmatoDefinitivo());
  protected readonly mandatoModificabile = computed(
    () => this.mostraSezioneMandato() && this.utenteAbilitatoValidareUo() === 'S' && this.anticipoMandato()!.statoMandato !== 'DEF',
  );

  readonly linkStampa = computed(() => `api/rest/public/printOrdineMissione?idMissione=${this.modello().id}&token=${this.session.token() ?? ''}`);
  readonly linkScarica = computed(() => `api/rest/public/zipDocumentiOrdineMissione?idMissione=${this.modello().id}&token=${this.session.token() ?? ''}`);

  constructor() {
    // CUP da SIGLA: se la GAE ne ha uno solo si imposta e il campo si disabilita, altrimenti resta modificabile
    effect(() => {
      const gae = this.gaeCup();
      untracked(() => this.aggiornaCup(gae));
    });
    // il terzo del mandato si cerca quando e' noto il dipendente (watch su accountModel)
    effect(() => {
      this.accountModel();
      untracked(() => this.caricaTerzoMandato());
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
    this.versioneModello++;
    this.modello.set(ordineForm(m));
    this.run(this.dateService.today(), (oggi) => {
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
    this.restNazioni();
    this.restCds(m.anno!, m['cdsRich'] as string);
    this.reloadCds(m['cdsRich'] as string);
    this.restCapitoli(m.anno!, m.presidente);
    this.restCdsCompetenza(m.anno!);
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
        this.run(this.proxy.getPerson(model.uid!), (persona) => {
          if (persona) {
            this.accountModel.set(persona);
            this.session.storageSet('accountWork', persona);
          }
        });
      }
      this.restNazioni();
      this.restCds(model.anno!, model.cdsSpesa);
      this.restCdsCompetenza(model.anno!);
      this.restUo(model.anno!, model.cdsSpesa, model.uoSpesa);
      this.restUoCompetenza(model.anno!, model.cdsCompetenza, model.uoCompetenza);
      this.restCdr(model.uoSpesa, 'S');
      this.restGae(model.anno!, model.pgProgetto, model.cdrSpesa, model.uoSpesa);
      this.restModulo(model.anno!, model.uoSpesa, model.pgProgetto);
      this.restCapitoli(model.anno!, model.presidente);
      this.sostituisciModello(model);
      this.inizializzaFormPerModifica();
      this.gestioneUtenteAbilitatoValidare(model.uoSpesa);
      this.getDatiUo(model.uoSpesa);
      this.caricaMandatoAnticipo();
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

  private restCds(anno: number, cds: string | null | undefined): void {
    this.sigla.cds(anno).subscribe({
      next: (lista) => {
        if (!lista) {
          this.elencoCds.set([]);
          return;
        }
        if (lista.length === 1) {
          this.elencoCds.set(lista);
          this.aggiorna({ cdsSpesa: lista[0].cd_proprio_unita });
        } else if (cds) {
          // il CdS richiesto in testa all'elenco
          this.elencoCds.set([...lista.filter((c) => c.cd_proprio_unita === cds), ...lista.filter((c) => c.cd_proprio_unita !== cds)]);
          this.aggiorna({ cdsSpesa: cds });
        }
      },
      error: () => undefined,
    });
  }

  private restCdsCompetenza(anno: number): void {
    this.sigla.cds(anno).subscribe({
      next: (lista) => {
        this.elencoCdsCompetenza.set(lista ?? []);
      },
      error: () => undefined,
    });
  }

  private restNazioni(): void {
    this.sigla.nazioni().subscribe((lista) => {
      if (lista !== undefined) this.nazioni.set(lista);
    });
  }

  private restUo(anno: number, cds: string | null | undefined, uoRich: string | null | undefined): void {
    this.run(this.proxy.getUos(anno, cds ?? null, uoRich as string), (result) => {
      if (result && result.data) {
        const elementi = result.data.elements;
        this.elencoUo.set(elementi ?? []);
        if (elementi && elementi.length === 1) {
          const uo = elementi[0].cd_unita_organizzativa;
          this.aggiorna({ uoSpesa: uo });
          this.impostaGestioneResponsabileGruppo(uo);
          this.restCdr(uo, 'N');
        }
      } else {
        this.elencoUo.set([]);
      }
    });
  }

  private restUoCompetenza(anno: number, cds: string | null | undefined, uo: string | null | undefined): void {
    this.elencoUoCompetenza.set([]);
    if (!cds) return;
    this.run(this.proxy.getUos(anno, cds, uo as string), (result) => {
      if (result && result.data) {
        const elementi = result.data.elements;
        this.elencoUoCompetenza.set(elementi ?? []);
        if (elementi && elementi.length === 1) this.aggiorna({ uoCompetenza: elementi[0].cd_unita_organizzativa });
      } else {
        this.elencoUoCompetenza.set([]);
      }
    });
  }

  private restCdr(uo: string | null | undefined, daQuery: string): void {
    if (!uo) {
      this.elencoCdr.set([]);
      return;
    }
    this.elencoCdr.set([]);
    this.sigla.cdr(uo).subscribe({
      next: (lista) => {
        if (lista === undefined) return;
        this.elencoCdr.set(lista);
        if (lista.length === 1) {
          this.aggiorna({ cdrSpesa: lista[0].cd_centro_responsabilita });
          if (daQuery !== 'S') {
            const m = this.modello();
            this.restGae(m.anno!, m.pgProgetto, m.cdrSpesa, m.uoSpesa);
            this.restModulo(m.anno!, m.uoSpesa, m.pgProgetto);
          }
        }
      },
      error: () => undefined,
    });
  }

  private restModulo(anno: number, uo: string | null | undefined, pgProgetto: number | null | undefined): void {
    if (!uo) {
      this.elencoModuli.set([]);
      return;
    }
    this.elencoModuli.set([]);
    this.sigla.moduli(anno, uo, pgProgetto).subscribe({
      next: (lista) => {
        if (!lista) {
          this.elencoModuli.set([]);
          return;
        }
        this.elencoModuli.set(lista);
        // con un solo modulo si salva la descrizione (campo 'modulo' dell'ordine)
        if (lista.length === 1) this.aggiorna({ modulo: lista[0].ds_progetto });
      },
      error: () => undefined,
    });
  }

  private restGae(anno: number, modulo: number | null | undefined, cdr: string | null | undefined, uo: string | null | undefined): void {
    if (!(cdr || modulo || uo)) {
      this.elencoGae.set([]);
      return;
    }
    this.elencoGae.set([]);
    // senza modulo e senza CdR non c'e' nulla da cercare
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

  restCapitoli(anno: number, presidente: string | undefined): void {
    this.sigla.voci(anno, presidente).subscribe({
      next: (lista) => {
        if (!lista) {
          this.elencoVoci.set([]);
          return;
        }
        this.elencoVoci.set(lista);
        if (lista.length === 1) this.aggiorna({ voce: lista[0].cd_elemento_voce });
      },
      error: () => this.elencoVoci.set([]),
    });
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
    this.restUo(this.anno, cds, this.modello()['uoRich'] as string);
  }

  reloadUo(uo: string): void {
    this.getDatiUo(uo);
    this.gestioneUtenteAbilitatoValidare(uo);
    this.annullaCdr();
    this.impostaGestioneResponsabileGruppo(uo);
    this.restCdr(uo, 'N');
  }

  reloadCdr(cdr: string): void {
    this.annullaModulo();
    const m = this.modello();
    this.restGae(this.anno, null, cdr, m.uoSpesa);
    this.restModulo(this.anno, m.uoSpesa, m.pgProgetto);
  }

  /** Cambio del CDS di competenza: se lo si toglie, si toglie anche la UO di competenza (e il suo elenco). */
  onCdsCompetenza(cds: string | number | null): void {
    this.imposta('cdsCompetenza', cds == null || cds === '' ? null : String(cds));
    if (!cds) {
      this.aggiorna({ uoCompetenza: null });
      this.elencoUoCompetenza.set(null);
    }
  }

  reloadCdsCompetenza(cds: string): void {
    this.aggiorna({ uoCompetenza: null });
    this.restUoCompetenza(this.anno, cds, null);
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
    this.run(this.proxy.getPersonsForCds(this.modello().cdsSpesa, uo, false, true), (persone) => {
      if (persone) {
        this.elencoResponsabiliGruppo.set(persone);
        this.disableResponsabileGruppo.set(false);
      }
    });
  }

  private gestioneUtenteAbilitatoValidare(uo: string | null | undefined): void {
    const trovata = uoSpeciale(this.session.account(), uo ?? undefined);
    const abilitato = !!trovata?.some((u) => u.ordine_da_validare === 'S');
    this.utenteAbilitatoValidareUo.set(abilitato ? 'S' : 'N');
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
        const trovata = this.elencoVoci().some((v) => v.cd_elemento_voce === voce && v.fl_missioni_presidenza === true);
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
      this.restUo(m.anno!, m.cdsSpesa, m.uoSpesa);
      this.restGae(m.anno!, m.pgProgetto, m.cdrSpesa, m.uoSpesa);
      this.restModulo(m.anno!, m.uoSpesa, m.pgProgetto);
    }
    if (m.cdsCompetenza) this.restCdsCompetenza(m.anno!);
    if (m.uoCompetenza) this.restUoCompetenza(m.anno!, m.cdsCompetenza, m.uoCompetenza);
    if (m.cdrSpesa) this.restCdr(m.uoSpesa, 'S');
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
    this.ui.confirmCRUD(
      `Si sta per confermare l'Ordine di Missione ${this.testoOrdine()}. L'operazione avvierà il processo di autorizzazione e l'ordine non sarà più modificabile. Si desidera Continuare?`,
      () => this.azione('confirm', "Ordine di Missione confermato e inviato all'approvazione.", (d) => this.dopoConferma(d)),
    );
  }

  sendToManagerOrdineMissione(): void {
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
    this.sostituisciModello(dati);
    this.disabilitaOrdineMissione.set(this.impostaDisabilitaOrdineMissione());
    location.hash = '#/';
  }

  private dopoModifica(dati: Ordine, vaAllaHome: boolean): void {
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
    const m = this.modello();
    this.session.setRootValue('salvataggio', true);
    if (m.id !== undefined && (m.id as unknown) !== '') {
      const autoPropria = m.utilizzoAutoPropria;
      const anticipo = m.richiestaAnticipo;
      this.servizio.salva('modify', m).subscribe({
        next: (valore) => {
          this.session.setRootValue('salvataggio', false);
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

  // ===================== mandato dell'anticipo

  private pulisciAnticipoMandato(anticipo: AnticipoMandato): AnticipoMandato {
    const copia = { ...anticipo };
    delete copia['ordineMissione'];
    delete copia['dataRichiesta'];
    delete copia['dataMandato'];
    return copia;
  }

  private caricaMandatoAnticipo(): void {
    this.anticipoMandato.set(null);
    this.terzoSiglaMandato.set(null);
    if (!this.isOrdineFirmatoDefinitivo() || !this.modello().id) return;
    this.servizio.anticipo(this.modello().id!).subscribe((anticipo) => {
      if (!anticipo || !anticipo.id) return;
      const a = this.pulisciAnticipoMandato(anticipo);
      if (!a.anticipoRicevuto) a.anticipoRicevuto = 'N';
      this.anticipoMandato.set(a);
      // estremi già salvati con importo: mandato già verificato
      this.mandatoVerificato.set(!!(a.anticipoAnnoMandato && a.anticipoNumeroMandato && a.anticipoImporto !== null && a.anticipoImporto !== undefined));
      this.caricaTerzoMandato();
    });
  }

  private caricaTerzoMandato(): void {
    const account = this.accountModel();
    const cf = account ? (account['codice_fiscale'] as string | undefined) : undefined;
    if (!this.anticipoMandato() || this.terzoSiglaMandato() || !cf) return;
    this.run(this.proxy.getTerzo(cf), (ret) => {
      const terzo = ret?.data?.elements?.[0];
      if (terzo) {
        this.terzoSiglaMandato.set(terzo);
        this.run(this.proxy.getModalitaPagamento(terzo.cd_terzo), (mp) => {
          if (mp && mp.data) this.modalitaPagamentosMandato.set(mp.data.elements ?? []);
        });
        this.recuperoBancheMandato(this.anticipoMandato()!.tipoPagamento);
      } else {
        this.ui.error('Errore recupero dati SIGLA per il codice fiscale ' + cf);
      }
    });
  }

  private recuperoBancheMandato(tipoPagamento: string | null | undefined): void {
    this.bancheMandato.set([]);
    const terzo = this.terzoSiglaMandato();
    if (!terzo || !tipoPagamento) return;
    this.run(this.proxy.getTerzoModalitaPagamento(terzo.cd_terzo, tipoPagamento), (ret) => {
      if (ret && ret.data) {
        const banche = ret.data.elements ?? [];
        this.bancheMandato.set(banche);
        if (this.mandatoModificabile() && !this.anticipoMandato()!.pgBanca && banche.length === 1) {
          this.impostaMandato({ pgBanca: banche[0].pg_banca, iban: banche[0].codice_iban });
        }
      }
    });
  }

  impostaMandato(patch: Partial<AnticipoMandato>): void {
    this.anticipoMandato.update((a) => (a ? { ...a, ...patch } : a));
  }

  onChangeModpagMandato(modpag: string | null): void {
    this.impostaMandato({ modpag, pgBanca: null, iban: null, tipoPagamento: null });
    const trovata = modpag ? this.modalitaPagamentosMandato().find((m) => m.cd_modalita_pag === modpag) : undefined;
    if (trovata) {
      this.impostaMandato({ tipoPagamento: trovata.ti_pagamento });
      this.recuperoBancheMandato(trovata.ti_pagamento);
    }
  }

  onChangeBancaMandato(pgBanca: number | null): void {
    const banca = pgBanca ? this.bancheMandato().find((b) => b.pg_banca === pgBanca) : undefined;
    this.impostaMandato({ pgBanca, iban: banca ? banca.codice_iban : null });
  }

  /** Cambiando anno o numero il mandato va verificato di nuovo. */
  onChangeEstremiMandato(patch: Partial<AnticipoMandato>): void {
    this.mandatoVerificato.set(false);
    this.impostaMandato({ ...patch, anticipoImporto: null });
  }

  verificaMandatoAnticipo(): void {
    const m = this.anticipoMandato()!;
    if (!m.anticipoAnnoMandato || !m.anticipoNumeroMandato) {
      this.ui.error("Indicare l'anno e il numero del mandato");
      return;
    }
    const terzo = this.terzoSiglaMandato();
    if (!terzo) {
      this.ui.error('Dati SIGLA del richiedente non ancora disponibili. Riprovare.');
      return;
    }
    this.mandatoVerificato.set(false);
    this.run(this.proxy.getMandato(terzo.cd_terzo, m.anticipoAnnoMandato, m.anticipoNumeroMandato), (ret) => {
      const dati = ret && ret.data && ret.data.elements ? ret.data.elements[0] : null;
      if (dati) {
        this.impostaMandato({ anticipoImporto: dati.im_pagato_incassato });
        this.mandatoVerificato.set(true);
      } else {
        this.impostaMandato({ anticipoImporto: null });
        this.ui.error('Il mandato specificato non esiste oppure è stato EMESSO ma non ancora PAGATO. Si prega di verificare.');
      }
    });
  }

  salvaMandato(): void {
    const m = this.anticipoMandato()!;
    if (!m.modpag) {
      this.ui.error('Indicare la Modalità di Pagamento');
      return;
    }
    if (!m.pgBanca) {
      this.ui.error('Indicare i Dati della Modalità di Pagamento');
      return;
    }
    const datiMandatoIndicati = m.anticipoRicevuto === 'S' || m.anticipoAnnoMandato || m.anticipoNumeroMandato;
    if (datiMandatoIndicati && !(m.anticipoRicevuto === 'S' && m.anticipoAnnoMandato && m.anticipoNumeroMandato)) {
      this.ui.error("E' necessario indicare tutti i campi dell'anticipo ricevuto e del mandato, oppure nessuno.");
      return;
    }
    if (datiMandatoIndicati && !this.mandatoVerificato()) {
      this.ui.error('Verificare l\'esistenza del mandato cliccando sull\'icona <mat-icon>search</mat-icon>');
      return;
    }
    this.ui.confirmCRUD(
      `Si stanno salvando i dati del mandato dell'Ordine di Missione Numero: ${this.modello().numero}. Dopo il salvataggio non saranno più modificabili e verranno riportati nel rimborso. Si desidera continuare?`,
      () => this.eseguiSalvataggioMandato(),
    );
  }

  /** Salvataggio unico (definitivo): dopo il salvataggio i dati del mandato non sono più modificabili. */
  private eseguiSalvataggioMandato(): void {
    this.session.setRootValue('salvataggio', true);
    this.servizio.salvaMandato(this.pulisciAnticipoMandato(this.anticipoMandato()!)).subscribe({
      next: (risposta) => {
        this.session.setRootValue('salvataggio', false);
        this.anticipoMandato.set(this.pulisciAnticipoMandato(risposta));
        this.ui.ok_message('Dati del mandato salvati.');
      },
      error: () => this.session.setRootValue('salvataggio', false),
    });
  }

  /** Le callback delle promesse rientrano nella zona di Angular per aggiornare i signal. */
  private run<T>(promise: PromiseLike<T>, done: (value: T) => void): void {
    promise.then((value) => done(value));
  }

}
