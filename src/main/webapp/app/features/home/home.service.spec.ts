import { dataRelease } from './home.service';

describe('dataRelease', () => {
  it('legge la data della prima intestazione di versione', () => {
    expect(dataRelease('# News\n## VERSIONE 3.2.1 del 10/11/2026\n...\n## VERSIONE 3.2.0 del 01/10/2026')).toBe('10/11/2026');
    expect(dataRelease('nessuna versione')).toBeUndefined();
    expect(dataRelease(null)).toBeUndefined();
  });
});
