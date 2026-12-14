import { TestBed } from '@angular/core/testing';

import { ICONE_BOOTSTRAP_ITALIA, IconaComponent, iconaBootstrapItalia } from './icona.component';
import { STATI_LAVORO, iconaFlusso, iconaStato } from '../stato-documento/stato-documento';

// Che ogni icona della tabella esista nello sprite servito dalla build lo controlla e2e/smoke.spec.ts.
describe('IconaComponent', () => {
  it('nomi Material, nomi it-* e nomi sconosciuti', () => {
    expect(iconaBootstrapItalia('save')).toBe('it-check-circle');
    expect(iconaBootstrapItalia('it-burger')).toBe('it-burger');
    expect(iconaBootstrapItalia('mi-patente')).toBe('mi-patente');
    expect(iconaBootstrapItalia('badge')).toBe('mi-patente');
    expect(iconaBootstrapItalia('nome_sconosciuto')).toBe('it-info-circle');
    expect(iconaBootstrapItalia('')).toBe('');
    expect(iconaBootstrapItalia(undefined)).toBe('');
  });

  it('le icone degli stati dei documenti sono nella tabella', () => {
    const nomi = [
      ...['INS', 'INR', 'CON', 'DEF', 'ANN', 'ANA', 'XYZ'].map(iconaStato),
      ...['INV', 'FPF', 'APP', 'RUO', 'RUS', 'ANN', 'XYZ'].map(iconaFlusso),
      ...Object.values(STATI_LAVORO).map((s) => s.icona),
      'report',
    ];
    expect(nomi.filter((n) => !(n in ICONE_BOOTSTRAP_ITALIA))).toEqual([]);
  });

  it('mostra lo svg dello sprite, nascosto ai lettori di schermo', () => {
    const fixture = TestBed.createComponent(IconaComponent);
    fixture.componentRef.setInput('nome', 'menu');
    fixture.componentRef.setInput('classi', 'icon-white');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(host.getAttribute('data-icona')).toBe('menu');
    expect(host.querySelector('svg')!.getAttribute('class')).toBe('icon icon-white');
    expect(host.querySelector('use')!.getAttribute('href')).toBe('bootstrap-italia/svg/sprites.svg#it-burger');
  });

  it('le icone dell\'applicazione (mi-...) vengono dal loro sprite', () => {
    const fixture = TestBed.createComponent(IconaComponent);
    fixture.componentRef.setInput('nome', 'directions_car');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('use')!.getAttribute('href')).toBe('images/icone-missioni.svg#mi-auto');
  });
});
