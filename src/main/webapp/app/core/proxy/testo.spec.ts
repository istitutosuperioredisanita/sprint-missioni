import { corrisponde, normalizzaTesto } from './testo';

describe('testo', () => {
  it('normalizzaTesto: minuscolo, senza accenti, spazi ridotti', () => {
    expect(normalizzaTesto('  NicolÒ   D\'Angelo ')).toBe('nicolo d\'angelo');
    expect(normalizzaTesto(null)).toBe('');
    expect(normalizzaTesto(undefined)).toBe('');
  });

  it('corrisponde: tutte le parole, in qualsiasi ordine, su cognome, nome, uid o matricola', () => {
    const p = { uid: 'nicolo.rossi', cognome: 'Rossi', nome: 'Nicolò', matricola: '4242' };
    expect(corrisponde(p, 'nicolo rossi')).toBe(true);
    expect(corrisponde(p, 'ROSSI nic')).toBe(true);
    expect(corrisponde(p, 'nicolo.ros')).toBe(true);
    expect(corrisponde(p, '4242')).toBe(true);
    expect(corrisponde(p, 'rossi mario')).toBe(false);
    expect(corrisponde(p, '   ')).toBe(false);
    expect(corrisponde({ uid: 'x' }, 'x')).toBe(false); // una lettera: solo l'inizio di cognome o nome, non l'uid
  });

  it('corrisponde: le parole di 1-2 lettere cercano solo all\'inizio di cognome o nome', () => {
    const p = { uid: 'nicolo.rossi', cognome: 'Rossi', nome: 'Nicolò', matricola: '42' };
    expect(corrisponde(p, 'r')).toBe(true);
    expect(corrisponde(p, 'ni')).toBe(true);
    expect(corrisponde(p, 'n r')).toBe(true);
    expect(corrisponde(p, 'o')).toBe(false); // c'e' in "Rossi", ma non all'inizio di una parola
    expect(corrisponde(p, '4')).toBe(false); // la matricola si cerca con 3 cifre o piu'
  });
});
