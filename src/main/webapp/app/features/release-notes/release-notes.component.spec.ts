import { markdownInHtml } from './release-notes.component';

describe('markdownInHtml (marked)', () => {
  it('titoli, grassetto ed elenchi delle note di rilascio', () => {
    const html = markdownInHtml('## VERSIONE 5.0.6 del 01/12/2026\n\n* **Manuali**: nuova pagina\n* FAQ');
    expect(html).toContain('<h2>VERSIONE 5.0.6 del 01/12/2026</h2>');
    expect(html).toContain('<li><strong>Manuali</strong>: nuova pagina</li>');
    expect(html).toContain('<li>FAQ</li>');
  });

  it('testo vuoto: nessun HTML', () => {
    expect(markdownInHtml('')).toBe('');
  });
});
