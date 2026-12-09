/**
 * Esegue al massimo `massimo` operazioni asincrone alla volta; le altre aspettano in coda, nell'ordine di arrivo.
 *
 * Serve quando si fanno molte richieste uguali (es. una per dipendente): il browser ne apre al massimo 6 per
 * server e le altre restano in fila, comprese quelle che l'utente fa nel frattempo (es. "Cerca"). Limitandole a
 * meno di 6 resta sempre una connessione libera per le richieste dell'utente, e il server non riceve centinaia
 * di chiamate tutte insieme. I risultati sono identici: cambia solo quante richieste sono in volo.
 */
export function limitaConcorrenza(massimo: number): <T>(operazione: () => Promise<T>) => Promise<T> {
  let attive = 0;
  const coda: (() => void)[] = [];

  const prossima = (): void => {
    if (attive >= massimo) return;
    const avvia = coda.shift();
    if (avvia) avvia();
  };

  return <T>(operazione: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      coda.push(() => {
        attive++;
        let promessa: Promise<T>;
        try {
          promessa = operazione();
        } catch (e) {
          promessa = Promise.reject(e);
        }
        promessa.then(resolve, reject).finally(() => {
          attive--;
          prossima();
        });
      });
      prossima();
    });
}
