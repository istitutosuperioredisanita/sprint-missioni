import { senzaBriciole, vociIntermedie } from './briciole';

describe('briciole di pane', () => {
  it('documenti sotto il loro elenco; mezzi, anticipo e dettagli sotto elenco e documento', () => {
    expect(vociIntermedie('/elenco-ordini-missione')).toEqual([]);
    expect(vociIntermedie('/ordine-missione/2').map((v) => v.link)).toEqual(['#/elenco-ordini-missione']);
    expect(vociIntermedie('/ordine-missione').map((v) => v.link)).toEqual(['#/elenco-ordini-missione']);
    expect(vociIntermedie('/ordine-missione/taxi/2/N').map((v) => v.link)).toEqual(['#/elenco-ordini-missione', '#/ordine-missione/2']);
    expect(vociIntermedie('/ordine-missione/richiesta-anticipo/5/S').map((v) => v.link)).toEqual(['#/elenco-ordini-missione', '#/ordine-missione/5']);
    expect(vociIntermedie('/rimborso-missione/rimborso-missione-dettagli/9/N/x/y').map((v) => v.link)).toEqual(['#/elenco-rimborsi-missione', '#/rimborso-missione/9']);
    expect(vociIntermedie('/annullamento-rimborso-missione/90').map((v) => v.link)).toEqual(['#/elenco-rimborsi-missione']);
  });

  it('niente briciole in home, sul login e nelle pagine di errore', () => {
    for (const p of ['/', '', '/login', '/logout', '/error']) expect(senzaBriciole(p)).toBe(true);
    expect(senzaBriciole('/faq')).toBe(false);
  });
});
