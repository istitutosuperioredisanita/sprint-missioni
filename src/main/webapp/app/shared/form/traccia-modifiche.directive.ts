import { Directive, inject, OnDestroy } from '@angular/core';

import { ModificheService } from '../../core/routing/modifiche-non-salvate';

/**
 * Segue le modifiche dell'utente nella pagina su cui sta: ogni campo scritto o cambiato (eventi input e change del
 * browser, compresi dipendente, mandato e file scelti) segna la pagina come modificata in ModificheService. I valori
 * impostati dal codice (caricamento del documento, ricerche a cascata) non generano eventi e non contano.
 *
 * Con modifiche in sospeso, cambiare pagina chiede conferma (guardia confermaUscita) e chiudere o ricaricare la scheda
 * la chiede al browser.
 */
@Directive({
  selector: '[appTracciaModifiche]',
  host: {
    '(input)': 'modifiche.segna()',
    '(change)': 'modifiche.segna()',
    '(window:beforeunload)': 'primaDiChiudere($event)',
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

  protected primaDiChiudere(evento: BeforeUnloadEvent): void {
    if (!this.modifiche.modificato()) return;
    evento.preventDefault();
    // per i browser che chiedono conferma solo con returnValue valorizzato
    evento.returnValue = '';
  }
}
