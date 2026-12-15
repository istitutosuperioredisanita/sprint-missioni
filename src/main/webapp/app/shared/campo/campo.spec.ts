import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField, required } from '@angular/forms/signals';

import { comeValoreData, daValoreData } from './data.component';
import { CAMPI } from './index';

@Component({
  imports: [FormField, ...CAMPI],
  template: `
    <app-campo etichetta="Nome" [campo]="modulo.nome">
      <input appCampo [formField]="modulo.nome" />
      <span campoAiuto>Come sul documento</span>
      <span campoErrore>Il nome e' obbligatorio</span>
    </app-campo>
    <app-campo etichetta="Colore">
      <select appCampo [appScelta]="colore()" (sceltaChange)="colore.set($event)">
        @for (c of colori; track c.id) {
          <option [appOpzione]="c">{{ c.nome }}</option>
        }
      </select>
    </app-campo>
    <app-campo etichetta="Giorno"><app-data [(value)]="giorno" min="2026-01-01" /></app-campo>
  `,
})
class Ospite {
  readonly dati = signal({ nome: '' });
  readonly modulo = form(this.dati, (p) => required(p.nome));
  readonly colori = [
    { id: 1, nome: 'Blu' },
    { id: 2, nome: 'Verde' },
  ];
  readonly colore = signal<{ id: number; nome: string } | null>(this.colori[1]);
  readonly giorno = signal<Date | null>(new Date(2026, 6, 14));
}

describe('campi di Bootstrap Italia', () => {
  it('etichetta collegata al controllo; errore solo dopo il tocco, al posto dell\'aiuto', async () => {
    const f = TestBed.createComponent(Ospite);
    await f.whenStable();
    const el: HTMLElement = f.nativeElement;
    const input = el.querySelector('input')!;
    expect(input.classList).toContain('form-control');
    expect(el.querySelector('label')!.getAttribute('for')).toBe(input.id);
    expect(el.textContent).toContain('Come sul documento');
    expect(el.textContent).not.toContain("obbligatorio");

    input.dispatchEvent(new Event('blur'));
    await f.whenStable();
    expect(el.textContent).toContain("Il nome e' obbligatorio");
    expect(input.classList).toContain('is-invalid');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector('#' + input.getAttribute('aria-describedby'))!.textContent).toContain('obbligatorio');
  });

  it('select con valori oggetto: mostra il valore e restituisce l\'oggetto scelto', async () => {
    const f = TestBed.createComponent(Ospite);
    await f.whenStable();
    const select: HTMLSelectElement = f.nativeElement.querySelector('select');
    expect(select.classList).toContain('form-select');
    expect(select.selectedOptions[0].textContent).toBe('Verde');
    select.selectedIndex = 0;
    select.dispatchEvent(new Event('change'));
    await f.whenStable();
    expect(f.componentInstance.colore()).toBe(f.componentInstance.colori[0]);
    f.componentInstance.colore.set(null);
    await f.whenStable();
    expect(select.selectedIndex).toBe(-1);
  });

  it('data: input type="date" in aaaa-mm-gg, valore Date a mezzanotte locale', async () => {
    const f = TestBed.createComponent(Ospite);
    await f.whenStable();
    const data: HTMLInputElement = f.nativeElement.querySelector('input[type="date"]');
    expect(data.value).toBe('2026-07-14');
    expect(data.min).toBe('2026-01-01');
    data.value = '2026-12-31';
    data.dispatchEvent(new Event('change'));
    await f.whenStable();
    expect(f.componentInstance.giorno()).toEqual(new Date(2026, 11, 31));
  });

  it('conversioni delle date', () => {
    expect(comeValoreData(new Date(2026, 0, 2, 23))).toBe('2026-01-02');
    expect(comeValoreData(null)).toBe('');
    expect(daValoreData('2026-02-03')).toEqual(new Date(2026, 1, 3));
    expect(daValoreData('')).toBeNull();
  });
});
