import { AccountUtente } from '../modelli/modelli';

/**
 * Tipi dei dati di SIPER e SIGLA letti tramite il proxy del backend. I servizi esterni non garantiscono la forma
 * delle risposte: i campi sono opzionali e, dove il contenuto non serve all'applicazione, restano `unknown`.
 */

/** Risposta come quella di $http: il corpo e' in data (per SIGLA: data.elements). */
export interface RispostaProxy<T = unknown> {
  data: T;
}

/** Riga generica di una ricerca SIGLA: chi legge un campo ne controlla il tipo. */
export type VoceSigla = Record<string, unknown>;

/** Elenco restituito dalle ricerche SIGLA del proxy. */
export type ElencoSigla<T = VoceSigla> = RispostaProxy<{ elements?: T[] } | null>;

/** Dipendente di SIPER (api/account-info, api/rest/personForUo, api/rest/personForCds, api/rest/direttore). */
export interface PersonaSiper {
  uid: string;
  codice_fiscale?: string | null;
  matricola?: string | null;
  nome?: string | null;
  cognome?: string | null;
  email_comunicazioni?: string | null;
  comune_nascita?: string | null;
  data_nascita?: string | null;
  comune_residenza?: string | null;
  indirizzo_residenza?: string | null;
  num_civico_residenza?: string | null;
  cap_residenza?: string | null;
  provincia_residenza?: string | null;
  profilo?: string | null;
  struttura_appartenenza?: string | null;
  sigla_sede?: string | null;
  codice_sede?: string | null;
  codice_uo?: string | null;
  livello_profilo?: string | null;
  data_cessazione?: string | null;
  allUoForUsersSpecial?: unknown;
  uoForUsersSpecial?: { codice_uo: string }[];
}

/** Terzo per compenso di SIGLA (api/rest/terzoPerCompenso). */
export interface TerzoPerCompenso {
  codice_fiscale?: string | null;
  /** 'D' dipendente, 'A' altro rapporto. */
  ti_dipendente_altro?: string | null;
  ds_comune_fiscale?: string | null;
  ds_tipo_rapporto?: string | null;
}

/**
 * Utente per cui si lavora, costruito da ProxyService.buildPerson con i dati di SIPER. I valori sono quelli di
 * SIPER (possono essere null): i tipi seguono AccountUtente, che e' come l'applicazione li usa.
 */
export type UtenteLavoro = AccountUtente & {
  matricola?: string | null;
  userRoles: string[];
  comune_nascita?: string | null;
  data_nascita?: string | null;
  comune_residenza?: string | null;
  indirizzo_residenza?: string | null;
  num_civico_residenza?: string | null;
  indirizzo_completo_residenza?: string | null;
  cap_residenza?: string | null;
  provincia_residenza?: string | null;
  codice_fiscale?: string | null;
  profilo?: string;
  struttura_appartenenza: string;
  codice_sede?: string | null;
  livello?: string | null;
  allUoForUsersSpecial?: unknown;
  isAccountLDAP: true;
};

/** Terzo di SIGLA (ProxyService.getTerzo). */
export interface TerzoSigla {
  cd_terzo: number;
  cd_anag?: unknown;
}

/** Mandato di pagamento dell'anticipo (ProxyService.getMandato). */
export interface MandatoSigla {
  im_pagato_incassato?: number | null;
}

/** Documento di rimborso con i riferimenti della missione in SIGLA, per la ricerca dei mandati. */
export interface RiferimentiMissioneSigla {
  cdCdsSigla?: unknown;
  cdUoSigla?: unknown;
  esercizioSigla?: unknown;
  pgMissioneSigla?: unknown;
}
