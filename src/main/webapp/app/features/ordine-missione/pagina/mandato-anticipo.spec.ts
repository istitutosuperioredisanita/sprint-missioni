import { of } from 'rxjs';

import { ProxyService } from '../../../core/proxy/proxy.service';
import { UiService } from '../../../core/ui/ui.service';
import { MandatoAnticipoOrdine } from './mandato-anticipo';
import { AnticipoMandato, OrdineMissioneService } from './ordine-missione.service';

const attendi = () => new Promise((r) => setTimeout(r, 0));

function crea(stato: { firmato?: boolean; abilitato?: boolean; anticipo?: AnticipoMandato } = {}) {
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
    const { mandato, servizio } = crea({ firmato: false });
    mandato.carica();
    expect(servizio.anticipo).not.toHaveBeenCalled();
    expect(mandato.visibile()).toBe(false);
  });

  it('carica: anticipo senza campi di servizio, terzo, modalità di pagamento', async () => {
    const { mandato, proxy } = crea();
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
    const { mandato } = crea();
    mandato.carica();
    await attendi();
    mandato.cambiaModalitaPagamento('BI');
    await attendi();
    expect(mandato.anticipo()).toMatchObject({ modpag: 'BI', tipoPagamento: 'B', pgBanca: 3, iban: 'IT00' });
  });

  it('verifica: mandato trovato riporta l\'importo; cambiando gli estremi va verificato di nuovo', async () => {
    const { mandato, proxy, ui } = crea();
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
    const { mandato, ui, servizio, salvataggio } = crea();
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
