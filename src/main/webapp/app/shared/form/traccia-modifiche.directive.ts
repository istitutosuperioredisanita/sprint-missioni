import { Directive, inject, OnDestroy } from '@angular/core';

import { ModificheService } from '../../core/routing/modifiche-non-salvate';

/**
 * Segue le modifiche dell'utente nella pagina su cui sta: quando un campo riceve il fuoco se ne ricorda il valore,
 * quando cambia (eventi input e change del browser, compresi dipendente, mandato e file scelti) ModificheService lo
 * confronta con quello di partenza. Conta solo un valore davvero diverso; i valori impostati dal codice (caricamento
 * del documento, ricerche a cascata) non generano eventi e non contano.
 *
 * Con modifiche in sospeso, il pulsante "Chiudi" della pagina chiede conferma (guardia confermaUscita); le altre uscite no.
 */
@Directive({
  selector: '[appTracciaModifiche]',
  host: {
    '(focusin)': 'modifiche.ricorda($event.target)',
    '(input)': 'modifiche.cambiato($event.target)',
    '(change)': 'modifiche.cambiato($event.target)',
  },
})
export class TracciaModificheDirective implements OnDestroy {
  protected readonly modifiche = inject(ModificheService);

  constructor() {
    this.modifiche.registra();
  }

  ngOnDestroy(): void {
    this.modifiche.rilascia();
  }
}
