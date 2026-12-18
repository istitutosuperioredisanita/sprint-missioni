import { of, throwError } from 'rxjs';

import { AnticipoMandato, OrdineMissioneService } from './ordine-missione.service';
import { CampiContabili, CatenaContabile } from './catena-contabile';
import { MandatoAnticipoOrdine } from './mandato-anticipo';
import { ProxyService } from '../../../core/proxy/proxy.service';
import { SiglaOrdineService, Voce } from './sigla-ordine.service';
import { UiService } from '../../../core/ui/ui.service';

/** Lascia girare le promesse in coda. */
const attendi = () => new Promise((r) => setTimeout(r, 0));

function crea(opzioni: { campoCds?: 'cdsSpesa' | 'cdsRich'; dopoUoUnica?: (uo: string) => void } = {}) {
  let modello: CampiContabili = { anno: 2026 };
  const sigla = {
    cds: vi.fn(),
    nazioni: vi.fn(),
    cdr: vi.fn(),
    moduli: vi.fn().mockReturnValue(of([])),
    gae: vi.fn().mockReturnValue(of([])),
  };
  const proxy = { getUos: vi.fn() };
  const aggiorna = vi.fn((campi: Partial<CampiContabili>) => (modello = { ...modello, ...campi }));
  const catena = new CatenaContabile({
    sigla: sigla as unknown as SiglaOrdineService,
    proxy: proxy as unknown as ProxyService,
    modello: () => modello,
    aggiorna,
    campoCds: opzioni.campoCds ?? 'cdsSpesa',
    dopoUoUnica: opzioni.dopoUoUnica,
  });
  return { catena, sigla, proxy, aggiorna, modello: () => modello };
}

describe('CatenaContabile', () => {
  it('voci delle select: codice e descrizione', () => {
    const { catena, sigla } = crea();
    sigla.cds.mockReturnValue(of([{ cd_proprio_unita: '000', ds_unita_organizzativa: 'Sede' }, { cd_proprio_unita: '001', ds_unita_organizzativa: 'Altra' }]));
    catena.caricaCds(2026, '000');
    expect(catena.opz.cds()).toEqual([
      { valore: '000', testo: '000 Sede' },
      { valore: '001', testo: '001 Altra' },
    ]);
    expect(catena.opz.uoCompetenza()).toEqual([]);
  });

  it('nuovo CdS di competenza: toglie la UO di competenza e cerca quelle del CdS', async () => {
    const { catena, proxy, aggiorna } = crea();
    proxy.getUos.mockResolvedValue({ data: { elements: [{ cd_unita_organizzativa: '001.002', ds_unita_organizzativa: 'UO' }] } });
    catena.cambiaCdsCompetenza(2026, '001');
    expect(aggiorna).toHaveBeenCalledWith({ uoCompetenza: null });
    expect(proxy.getUos).toHaveBeenCalled();
    await attendi();
    expect(catena.opz.uoCompetenza()).toEqual([{ valore: '001.002', testo: '001.002 UO' }]);
  });

  it('CdS unico: elenco e campo del modello indicato (cdsSpesa o cdsRich)', () => {
    const { catena, sigla, aggiorna } = crea({ campoCds: 'cdsRich' });
    sigla.cds.mockReturnValue(of([{ cd_proprio_unita: '000', ds_unita_organizzativa: 'Sede' }]));
    catena.caricaCds(2026, null);
    expect(catena.elencoCds().map((c) => c.cd_proprio_unita)).toEqual(['000']);
    expect(aggiorna).toHaveBeenCalledWith({ cdsRich: '000' });
  });

  it('più CdS: quello richiesto va in testa all\'elenco', () => {
    const { catena, sigla, aggiorna } = crea();
    sigla.cds.mockReturnValue(of([{ cd_proprio_unita: '001' }, { cd_proprio_unita: '002' }, { cd_proprio_unita: '003' }]));
    catena.caricaCds(2026, '002');
    expect(catena.elencoCds().map((c) => c.cd_proprio_unita)).toEqual(['002', '001', '003']);
    expect(aggiorna).toHaveBeenCalledWith({ cdsSpesa: '002' });
  });

  it('UO unica: si imposta, si chiama dopoUoUnica e si cercano i CdR', async () => {
    const dopo = vi.fn();
    const { catena, sigla, proxy, aggiorna } = crea({ dopoUoUnica: dopo });
    proxy.getUos.mockResolvedValue({ data: { elements: [{ cd_unita_organizzativa: '000.001', ds_unita_organizzativa: 'UO' }] } });
    sigla.cdr.mockReturnValue(of([{ cd_centro_responsabilita: '000.001.000' }, { cd_centro_responsabilita: '000.001.001' }]));
    catena.caricaUo(2026, '000', null);
    await attendi();
    expect(aggiorna).toHaveBeenCalledWith({ uoSpesa: '000.001' });
    expect(dopo).toHaveBeenCalledWith('000.001');
    expect(sigla.cdr).toHaveBeenCalledWith('000.001');
    expect(catena.elencoCdr()).toHaveLength(2);
  });

  it('CdR unico: si impostano GAE e moduli, ma non al caricamento di un documento (daQuery S)', () => {
    const { catena, sigla, aggiorna } = crea();
    aggiorna({ uoSpesa: '000.001' });
    sigla.cdr.mockReturnValue(of([{ cd_centro_responsabilita: '000.001.000' }]));
    catena.caricaCdr('000.001', 'S');
    expect(aggiorna).toHaveBeenCalledWith({ cdrSpesa: '000.001.000' });
    expect(sigla.gae).not.toHaveBeenCalled();

    catena.caricaCdr('000.001', 'N');
    expect(sigla.gae).toHaveBeenCalled();
    expect(sigla.moduli).toHaveBeenCalled();
  });

  it('GAE: senza modulo e senza CdR non si cerca nulla; con un solo risultato si imposta', () => {
    const { catena, sigla, aggiorna } = crea();
    catena.caricaGae(2026, null, null, '000.001');
    expect(sigla.gae).not.toHaveBeenCalled();
    expect(catena.elencoGae()).toEqual([]);

    sigla.gae.mockReturnValue(of([{ cd_linea_attivita: 'P001' }]));
    catena.caricaGae(2026, null, '000.001.000', '000.001');
    expect(catena.workingRestGae()).toBe(false);
    expect(aggiorna).toHaveBeenCalledWith({ gae: 'P001' });
  });

  it('modulo unico: se ne salva la descrizione', () => {
    const { catena, sigla, aggiorna } = crea();
    sigla.moduli.mockReturnValue(of([{ ds_progetto: 'Progetto' }]));
    catena.caricaModulo(2026, '000.001', null);
    expect(aggiorna).toHaveBeenCalledWith({ modulo: 'Progetto' });
  });

  it('voci: in errore l\'elenco si svuota solo se richiesto', () => {
    const { catena } = crea();
    catena.caricaVoci(of([{ cd_elemento_voce: 'A' }, { cd_elemento_voce: 'B' }] as Voce[]), true);
    expect(catena.elencoVoci()).toHaveLength(2);
    catena.caricaVoci(throwError(() => new Error('x')), false);
    expect(catena.elencoVoci()).toHaveLength(2);
    catena.caricaVoci(throwError(() => new Error('x')), true);
    expect(catena.elencoVoci()).toEqual([]);
  });

  it('UO di competenza: senza CdS l\'elenco resta vuoto; svuotaUoCompetenza lo riporta a null', () => {
    const { catena, proxy } = crea();
    catena.caricaUoCompetenza(2026, null, null);
    expect(proxy.getUos).not.toHaveBeenCalled();
    expect(catena.elencoUoCompetenza()).toEqual([]);
    catena.svuotaUoCompetenza();
    expect(catena.elencoUoCompetenza()).toBeNull();
  });
});

function creaMandato(stato: { firmato?: boolean; abilitato?: boolean; anticipo?: AnticipoMandato } = {}) {
  const servizio = {
    anticipo: vi.fn().mockReturnValue(of(stato.anticipo ?? { id: 5, anticipoRicevuto: null, ordineMissione: { id: 1 } })),
    salvaMandato: vi.fn((a: AnticipoMandato) => of({ ...a, statoMandato: 'DEF' })),
  };
  const proxy = {
    getTerzo: vi.fn().mockResolvedValue({ data: { elements: [{ cd_terzo: 77 }] } }),
    getModalitaPagamento: vi.fn().mockResolvedValue({ data: { elements: [{ cd_modalita_pag: 'BI', ds_modalita_pag: 'Bonifico', ti_pagamento: 'B' }] } }),
    getTerzoModalitaPagamento: vi.fn().mockResolvedValue({ data: { elements: [{ pg_banca: 3, codice_iban: 'IT00' }] } }),
    getMandato: vi.fn(),
  };
  const ui = { error: vi.fn(), ok_message: vi.fn(), confirmCRUD: vi.fn((_t: string, ok: () => void) => ok()) };
  const salvataggio = vi.fn();
  const mandato = new MandatoAnticipoOrdine({
    servizio: servizio as unknown as OrdineMissioneService,
    proxy: proxy as unknown as ProxyService,
    ui: ui as unknown as UiService,
    salvataggio,
    account: () => ({ login: 'mario', codice_fiscale: 'CF1' }),
    ordine: () => ({ id: 1, numero: 12 }),
    firmatoDefinitivo: () => stato.firmato ?? true,
    utenteAbilitatoValidare: () => stato.abilitato ?? true,
  });
  return { mandato, servizio, proxy, ui, salvataggio };
}

describe('MandatoAnticipoOrdine', () => {
  it('ordine non definitivo: nessun anticipo caricato', () => {
    const { mandato, servizio } = creaMandato({ firmato: false });
    mandato.carica();
    expect(servizio.anticipo).not.toHaveBeenCalled();
    expect(mandato.visibile()).toBe(false);
  });

  it('carica: anticipo senza campi di servizio, terzo, modalità di pagamento', async () => {
    const { mandato, proxy } = creaMandato();
    mandato.carica();
    await attendi();
    expect(mandato.anticipo()).toEqual({ id: 5, anticipoRicevuto: 'N' });
    expect(proxy.getTerzo).toHaveBeenCalledWith('CF1');
    expect(mandato.terzo()).toEqual({ cd_terzo: 77 });
    expect(mandato.modalitaPagamento()).toHaveLength(1);
    expect(mandato.visibile()).toBe(true);
    expect(mandato.modificabile()).toBe(true);
  });

  it('scelta della modalità: tipo di pagamento e banca unica impostati', async () => {
    const { mandato } = creaMandato();
    mandato.carica();
    await attendi();
    mandato.cambiaModalitaPagamento('BI');
    await attendi();
    expect(mandato.anticipo()).toMatchObject({ modpag: 'BI', tipoPagamento: 'B', pgBanca: 3, iban: 'IT00' });
  });

  it('verifica: mandato trovato riporta l\'importo; cambiando gli estremi va verificato di nuovo', async () => {
    const { mandato, proxy, ui } = creaMandato();
    mandato.carica();
    await attendi();
    mandato.verifica();
    expect(ui.error).toHaveBeenCalledWith("Indicare l'anno e il numero del mandato");

    mandato.cambiaEstremi({ anticipoAnnoMandato: 2026, anticipoNumeroMandato: 9 });
    proxy.getMandato.mockResolvedValue({ data: { elements: [{ im_pagato_incassato: 150 }] } });
    mandato.verifica();
    await attendi();
    expect(proxy.getMandato).toHaveBeenCalledWith(77, 2026, 9);
    expect(mandato.anticipo()?.anticipoImporto).toBe(150);
    expect(mandato.verificato()).toBe(true);

    mandato.cambiaEstremi({ anticipoNumeroMandato: 10 });
    expect(mandato.verificato()).toBe(false);
    expect(mandato.anticipo()?.anticipoImporto).toBeNull();
  });

  it('salva: dati incompleti rifiutati; dopo il salvataggio il mandato non è più modificabile', async () => {
    const { mandato, ui, servizio, salvataggio } = creaMandato();
    mandato.carica();
    await attendi();
    mandato.salva();
    expect(ui.error).toHaveBeenCalledWith('Indicare la Modalità di Pagamento');

    mandato.imposta({ modpag: 'BI', pgBanca: 3, anticipoRicevuto: 'S' });
    mandato.salva();
    expect(ui.error).toHaveBeenCalledWith("E' necessario indicare tutti i campi dell'anticipo ricevuto e del mandato, oppure nessuno.");

    mandato.imposta({ anticipoRicevuto: 'N' });
    mandato.salva();
    expect(servizio.salvaMandato).toHaveBeenCalled();
    expect(salvataggio).toHaveBeenNthCalledWith(1, true);
    expect(salvataggio).toHaveBeenLastCalledWith(false);
    expect(ui.ok_message).toHaveBeenCalledWith('Dati del mandato salvati.');
    expect(mandato.modificabile()).toBe(false);
  });
});
