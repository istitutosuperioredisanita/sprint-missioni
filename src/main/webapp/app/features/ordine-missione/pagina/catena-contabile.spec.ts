import { of, throwError } from 'rxjs';

import { ProxyService } from '../../../core/proxy/proxy.service';
import { CampiContabili, CatenaContabile } from './catena-contabile';
import { SiglaOrdineService, Voce } from './sigla-ordine.service';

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
