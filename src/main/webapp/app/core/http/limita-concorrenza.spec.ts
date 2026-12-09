import { limitaConcorrenza } from './limita-concorrenza';

describe('limitaConcorrenza', () => {
  it('non supera il massimo e restituisce i risultati nell\'ordine giusto', async () => {
    const coda = limitaConcorrenza(2);
    let attive = 0;
    let massimoVisto = 0;
    const lavoro = (n: number) =>
      coda(async () => {
        attive++;
        massimoVisto = Math.max(massimoVisto, attive);
        await new Promise((r) => setTimeout(r, 5));
        attive--;
        return n * 10;
      });
    const risultati = await Promise.all([1, 2, 3, 4, 5].map(lavoro));
    expect(risultati).toEqual([10, 20, 30, 40, 50]);
    expect(massimoVisto).toBe(2);
  });

  it('un errore non blocca la coda', async () => {
    const coda = limitaConcorrenza(1);
    const primo = coda(() => Promise.reject(new Error('no')));
    const secondo = coda(() => Promise.resolve('ok'));
    await expect(primo).rejects.toThrow('no');
    await expect(secondo).resolves.toBe('ok');
  });
});
