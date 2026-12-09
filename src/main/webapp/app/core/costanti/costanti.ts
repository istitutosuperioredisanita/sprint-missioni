/** Costanti dell'applicazione. */

export const USER_ROLES = {
  all: '*',
  admin: 'ROLE_ADMIN',
  user: 'ROLE_USER',
} as const;

export const TIPO_PAGAMENTO = {
  ALTRO: 'A',
  BANCA_ITALIA: 'I',
  POSTA: 'P',
  BANCA: 'B',
  BANCA_ESTERA: 'N',
  QUIETANZA: 'Q',
} as const;

export const APP_FOR_REST = {
  SIGLA: 'SIGLA',
  SIPER: 'SIPER',
  OIL: 'OIL',
} as const;

export const URL_REST = {
  PROXY: 'proxy/',
  STANDARD: 'api/proxy/',
} as const;

export const SIPER_REST = {
  PERSONS_FOR_UO: 'json/sedi/',
  GET_PERSON: 'json/userinfo/',
} as const;

export const SIGLA_REST = {
  CDS: 'ConsCdSAction.json',
  CDR: 'ConsCdRAction.json',
  UO: 'ConsUnitaOrganizzativaAction.json',
  NAZIONE: 'ConsNazioneAction.json',
  MODULO: 'ConsProgettiAction.json',
  GAE: 'ConsGAEAction.json',
  VOCE: 'ConsCapitoloAction.json',
  IMPEGNO: 'ConsImpegnoAction.json',
  IMPEGNO_GAE: 'ConsImpegnoGaeAction.json',
  TERZO: 'ConsTerzoAction.json',
  INQUADRAMENTO: 'ConsInquadramentoAction.json',
  MANDATO: 'ConsMandatoRevRestAction.json',
  DIVISA: 'restservice/servizirest/getDivisa',
  DATI_DIVISA: 'ConsDivisaAction.json',
  TIPO_PASTO: 'ConsMissioneTipoPastoAction.json',
  TIPO_SPESA: 'ConsMissioneTipoSpesaAction.json',
  BANCA: 'ConsBancaAction.json',
  TERZO_PER_COMPENSO: 'ConsTerzoPerCompensoAction.json',
  RIMBORSO_KM: 'ConsMissioneRimborsoKmAction.json',
  VALIDA_RIGA_RIMBORSO: 'restapi/missioni/validaMassimaleSpesa',
  STATO_IMPEGNO: 'restapi/missioni/impegno/',
  CUP_GAE: 'restapi/missioni/gae/',
  MOD_PAGAMENTO: 'ConsModalitaPagamentoAction.json',
  MANDATO_MISSIONE_SIGLA: 'ConsRiepilogoSiopeMandatiRestAction.json',
} as const;

export const COSTANTI = {
  UTENTE_SPECIALE: 'app.missioni',
  FORMATO_DATA: 'dd/MM/yyyy',
  CDS_SAC: 'ASR',
  ANNO_PARTENZA: 2017,
  UO_STANDARD_SAC: 'ASR.000',
  DEFAULT_VALUE_MAX_ITEM_FOR_PAGE_SIGLA_REST: 4999,
  // 10 MB era 10240000
  DEFAULT_MAX_FILE_SIZE: 5242880,
} as const;

/** Lingue disponibili, codici ISO 639-1 (per ora solo l'italiano). */
export const LANGUAGES: Record<string, string> = {
  it: 'Italiano',
  en: 'English',
};
