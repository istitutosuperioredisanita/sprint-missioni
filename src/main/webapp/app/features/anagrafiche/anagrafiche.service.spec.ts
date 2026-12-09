import { NUMERO_PATENTE_REGEX, normalizzaTarga, targaValida } from './anagrafiche.service';

describe('funzioni delle anagrafiche', () => {
  it('normalizzaTarga toglie spazi, punti e trattini', () => {
    expect(normalizzaTarga(' ab 123-c.d ')).toBe('AB123CD');
    expect(normalizzaTarga(null)).toBe('');
  });

  it('targaValida accetta solo il formato italiano (senza I, O, Q, U)', () => {
    expect(targaValida('ab 123 cd')).toBe(true);
    expect(targaValida('AI123CD')).toBe(false);
    expect(targaValida('AB12CD')).toBe(false);
  });

  it('numero patente nei due formati', () => {
    expect(NUMERO_PATENTE_REGEX.test('RM1234567A')).toBe(true);
    expect(NUMERO_PATENTE_REGEX.test('U1AB12345C')).toBe(true);
    expect(NUMERO_PATENTE_REGEX.test('1234')).toBe(false);
  });
});
