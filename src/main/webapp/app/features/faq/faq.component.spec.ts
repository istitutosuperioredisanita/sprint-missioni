import { corrisponde, normalizza, raggruppa, segmenti, separaRiferimento } from './faq.component';

describe('FAQ: ricerca e raggruppamento', () => {
  const faq = [
    { tipo: 'Rimborso Missione', anomalia: 'Perché non esiste un inquadramento valido?', risposta: 'Aspettare il 22 del mese.' },
    { tipo: 'Ordine di Missione', anomalia: 'Istituto non corretto', risposta: 'Aggiornare Gestione Istituti.' },
    { tipo: ' Rimborso Missione ', anomalia: 'Altra domanda', risposta: 'Altra risposta' },
    { anomalia: 'Senza categoria', risposta: '...' },
  ];

  it('normalizza toglie maiuscole e accenti', () => {
    expect(normalizza('Perché È così')).toBe('perche e cosi');
  });

  it('corrisponde se tutte le parole compaiono in categoria, domanda o risposta', () => {
    expect(corrisponde(faq[0], ['perche', 'inquadramento'])).toBe(true);
    expect(corrisponde(faq[0], ['rimborso', '22'])).toBe(true);
    expect(corrisponde(faq[0], ['perche', 'istituti'])).toBe(false);
    expect(corrisponde(faq[1], [])).toBe(true);
  });

  it('raggruppa per categoria (spazi tolti) nell\'ordine di arrivo', () => {
    const gruppi = raggruppa(faq);
    expect(gruppi.map((g) => [g.tipo, g.items.length])).toEqual([
      ['Rimborso Missione', 2],
      ['Ordine di Missione', 1],
      ['', 1],
    ]);
  });

  it('segmenti evidenzia le parole cercate mantenendo il testo originale', () => {
    expect(segmenti('Perché non esiste', ['perche'])).toEqual([
      { testo: 'Perché', trovato: true },
      { testo: ' non esiste', trovato: false },
    ]);
    expect(segmenti('abc abc', ['b'])).toEqual([
      { testo: 'a', trovato: false },
      { testo: 'b', trovato: true },
      { testo: 'c a', trovato: false },
      { testo: 'b', trovato: true },
      { testo: 'c', trovato: false },
    ]);
    expect(segmenti('testo', [])).toEqual([{ testo: 'testo', trovato: false }]);
    expect(segmenti('', ['x'])).toEqual([{ testo: '', trovato: false }]);
  });

  it('separaRiferimento toglie la riga "Linee guida § X" e restituisce la sezione', () => {
    expect(separaRiferimento('Si usa Invia.\n\nLinee guida § 3.2')).toEqual({ testo: 'Si usa Invia.', sezione: '3.2' });
    expect(separaRiferimento('Senza riferimento')).toEqual({ testo: 'Senza riferimento', sezione: null });
  });
});
