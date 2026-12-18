import { AccountUtente } from '../../core/modelli/modelli';
import { validaPerUo } from './annullamento-base';

describe('validaPerUo', () => {
  const account = {
    uoForUsersSpecial: [
      { codice_uo: '000001', ordine_da_validare: 'S' },
      { codice_uo: '000002', ordine_da_validare: 'N' },
    ],
  } as unknown as AccountUtente;

  it('vale solo per le UO dell\'utente speciale con ordine_da_validare = S (codice SIPER senza punto)', () => {
    expect(validaPerUo(account, '000.001')).toBe(true);
    expect(validaPerUo(account, '000.002')).toBe(false);
    expect(validaPerUo(account, '000.003')).toBe(false);
  });

  it('senza UO o senza utente speciale: no', () => {
    expect(validaPerUo(account, null)).toBe(false);
    expect(validaPerUo(undefined, '000.001')).toBe(false);
    expect(validaPerUo({} as AccountUtente, '000.001')).toBe(false);
  });
});
