import { contiene, numero, ordina } from './amministrazione.service';
import { domani, isoGiorno, mesePrecedente } from './audits.component';

describe('funzioni dell\'amministrazione', () => {
  it('ordina come orderBy, anche su campi annidati e al contrario', () => {
    const righe = [{ a: { b: 2 } }, { a: { b: 1 } }, { a: null }];
    expect(ordina(righe, 'a.b', false).map((r) => r.a?.b ?? null)).toEqual([null, 1, 2]);
    expect(ordina(righe, 'a.b', true).map((r) => r.a?.b ?? null)).toEqual([2, 1, null]);
    expect(righe[0].a?.b).toBe(2); // l'elenco originale non cambia
  });

  it('contiene cerca il testo in tutti i valori, senza maiuscole', () => {
    expect(contiene({ x: { y: 'Mario Rossi' } }, 'rossi')).toBe(true);
    expect(contiene({ x: 1 }, 'z')).toBe(false);
    expect(contiene(null, '')).toBe(true);
  });

  it('numero con separatori italiani', () => {
    expect(numero(1234567)).toBe('1.234.567');
    expect(numero(1.5, 2)).toBe('1,50');
    expect(numero(null)).toBe('');
    expect(numero(Infinity)).toBe('');
  });

  it('date degli audit: giorno, mese precedente (anche a gennaio) e domani', () => {
    expect(isoGiorno(new Date(2026, 0, 9))).toBe('2026-01-09');
    expect(mesePrecedente(new Date(2026, 0, 15))).toBe('2025-01-15');
    expect(mesePrecedente(new Date(2026, 5, 15))).toBe('2026-05-15');
    expect(domani(new Date(2026, 11, 31))).toBe('2027-01-01');
  });
});
