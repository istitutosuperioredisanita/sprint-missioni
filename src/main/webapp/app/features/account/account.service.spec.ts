import { coloreForza, forzaPassword, messaggioErrore } from './account.service';

describe('funzioni dell\'account', () => {
  it('forzaPassword applica le penalita\' previste', () => {
    expect(forzaPassword('abc')).toBe(10);
    expect(forzaPassword('abcdefgh')).toBe(10);
    expect(forzaPassword('abcdefG1')).toBe(40);
    expect(forzaPassword('abcdefG1!x')).toBe(61);
  });

  it('coloreForza: tacche e colore', () => {
    expect(coloreForza(10)).toEqual({ idx: 1, col: '#F00' });
    expect(coloreForza(40)).toEqual({ idx: 4, col: '#9F0' });
    expect(coloreForza(61)).toEqual({ idx: 5, col: '#0F0' });
  });

  it('messaggioErrore riconosce il 400 con il testo atteso', () => {
    expect(messaggioErrore({ status: 400, error: 'e-mail address already in use' }, 'e-mail address already in use')).toBe(true);
    expect(messaggioErrore({ status: 500, error: 'x' }, 'x')).toBe(false);
  });
});
