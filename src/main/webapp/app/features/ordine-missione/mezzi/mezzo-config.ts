import { TipoMezzo } from './mezzi.service';

export interface SpuntaMezzo {
  campo: string;
  label: string;
  /** Auto propria: urgenza e trasporto si modificano anche prima di "Modifica". */
  sempreModificabile?: boolean;
}

export interface ConfigMezzo {
  tipo: TipoMezzo;
  /** Prefisso delle traduzioni (ordine-missione-taxi, ...). */
  i18n: string;
  spunte: SpuntaMezzo[];
  campoNote: string;
  etichettaNote: string;
  /** Riquadro allegati (taxi e auto a noleggio). */
  allegati?: { elenco: string; caricamento: string };
  stampa: string;
  /** Testo della conferma di eliminazione della richiesta, prima di "per l'ordine di missione numero". */
  eliminazione: string;
  /** Lo stato CON dell'ordine blocca eliminazione e allegati (taxi e auto a noleggio). */
  bloccoConfermato: boolean;
  /** Le righe degli spostamenti si vedono solo dopo il salvataggio della richiesta. */
  spostamentiSoloDopoSalvataggio: boolean;
}

export const CONFIG_MEZZI: Record<TipoMezzo, ConfigMezzo> = {
  taxi: {
    tipo: 'taxi',
    i18n: 'ordine-missione-taxi',
    spunte: [
      { campo: 'mancanzaAssMezzi', label: 'ordine-missione-taxi.form.mancanza-assoluta-mezzi-pubblici' },
      { campo: 'mancanzaMezzi', label: 'ordine-missione-taxi.form.mancanza-non-assoluta-mezzi-pubblici' },
      { campo: 'trasportoMateriali', label: 'ordine-missione-taxi.form.necessità-trasporto-materiale' },
      { campo: 'motiviHandicap', label: 'ordine-missione-taxi.form.motivi-handicap-disabilità' },
    ],
    campoNote: 'utilizzoAltriMotivi',
    etichettaNote: 'ordine-missione-taxi.form.altri-motivi',
    allegati: {
      elenco: 'api/rest/ordineMissione/taxi/viewAttachments/',
      caricamento: 'api/rest/public/ordineMissione/taxi/uploadAllegati?idTaxi=',
    },
    stampa: 'api/rest/public/printOrdineMissioneTaxi',
    eliminazione: 'della richiesta del taxi',
    bloccoConfermato: true,
    spostamentiSoloDopoSalvataggio: true,
  },
  autoNoleggio: {
    tipo: 'autoNoleggio',
    i18n: 'ordine-missione-auto-noleggio',
    spunte: [
      { campo: 'esigenzeServizio', label: 'ordine-missione-auto-noleggio.form.motivo-esigenze-di-servizio' },
      { campo: 'motivataEccezionalita', label: 'ordine-missione-auto-noleggio.form.motivo-motivata-eccezionalità' },
    ],
    campoNote: 'note',
    etichettaNote: 'ordine-missione-auto-noleggio.form.note',
    allegati: {
      elenco: 'api/rest/ordineMissione/autoNoleggio/viewAttachments/',
      caricamento: 'api/rest/public/ordineMissione/autoNoleggio/uploadAllegati?idAutoNoleggio=',
    },
    stampa: 'api/rest/public/printOrdineMissioneAutoNoleggio',
    eliminazione: 'della richiesta del autoNoleggio',
    bloccoConfermato: true,
    spostamentiSoloDopoSalvataggio: true,
  },
  autoPropria: {
    tipo: 'autoPropria',
    i18n: 'ordine-missione-auto-propria',
    spunte: [
      { campo: 'utilizzoMotiviIspettivi', label: 'ordine-missione-auto-propria.form.motivi-ispettivi' },
      { campo: 'utilizzoMotiviSediDisagiate', label: 'ordine-missione-auto-propria.form.motivi-sedi-disagiate' },
      { campo: 'utilizzoMotiviUrgenza', label: 'ordine-missione-auto-propria.form.motivi-urgenza', sempreModificabile: true },
      { campo: 'utilizzoMotiviTrasporto', label: 'ordine-missione-auto-propria.form.motivi-trasporto', sempreModificabile: true },
    ],
    campoNote: 'utilizzoAltriMotivi',
    etichettaNote: 'ordine-missione-auto-propria.form.altri-motivi',
    stampa: 'api/rest/public/printOrdineMissioneAutoPropria',
    eliminazione: "della richiesta dell'auto propria",
    bloccoConfermato: false,
    spostamentiSoloDopoSalvataggio: false,
  },
};
