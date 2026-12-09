/** Account dell'utente come lo salva il login nella sessione del browser ('account'). */
export interface AccountUtente {
  login: string;
  uid?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  /** UO di appartenenza in SIPER. */
  codice_uo?: string | null;
  /** UO per cui l'utente puo' operare per conto di altri dipendenti. */
  uoForUsersSpecial?: { codice_uo: string }[];
  [key: string]: unknown;
}

/** Unita' organizzativa restituita da SIGLA tramite ProxyService.getUos. */
export interface UnitaOrganizzativa {
  cd_unita_organizzativa: string;
  ds_unita_organizzativa: string;
}

/** Dipendente di una UO restituito da ProxyService.getPersons. */
export interface Persona {
  uid: string;
  nome: string;
  cognome: string;
  matricola?: string;
  codice_fiscale?: string;
}

/** Inquadramento di SIGLA (ProxyService.getInquadramento). */
export interface InquadramentoSigla {
  pg_rif_inquadramento: number;
  cd_tipo_rapporto: string;
  dt_ini_validita: string;
  dt_fin_validita: string;
}

/** Mandato di pagamento di una missione (ProxyService.getMandatiMissioneSigla). */
export interface MandatoMissione {
  pg_mandato: number;
  dt_pagamento?: string | null;
  dt_trasmissione?: string | null;
  dt_emissione?: string | null;
}

/** Modalita' di pagamento di SIGLA (ProxyService.getModalitaPagamento). */
export interface ModalitaPagamento {
  cd_modalita_pag: string;
  ds_modalita_pag: string;
  ti_pagamento: string;
}

/** Banca di una modalita' di pagamento di SIGLA (ProxyService.getTerzoModalitaPagamento). */
export interface BancaTerzo {
  pg_banca: number;
  ds_abicab?: string;
  numero_conto?: string;
  codice_iban?: string;
}

/** Tipo di spesa di SIGLA (ProxyService.getTipiSpesa). */
export interface TipoSpesa {
  cd_ti_spesa: string;
  ds_ti_spesa: string;
  fl_giustificativo_richiesto?: boolean;
  fl_pasto?: boolean;
  fl_rimborso_km?: boolean;
  fl_trasporto?: boolean;
  fl_alloggio?: boolean;
  fl_ammissibile_con_rimborso?: boolean;
}

/** Tipo di pasto di SIGLA (ProxyService.getTipiPasto). */
export interface TipoPasto {
  cd_ti_pasto: string;
  limite_max_pasto?: number;
}

/** Indennita' chilometrica di SIGLA (ProxyService.getRimborsoKm). */
export interface RimborsoKm {
  indennita_chilometrica: number;
}
