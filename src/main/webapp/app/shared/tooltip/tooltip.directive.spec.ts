import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TooltipDirective } from './tooltip.directive';

@Component({
  imports: [TooltipDirective],
  template: `<button type="button" appTooltip="Stampa">x</button><button type="button" class="vuoto" appTooltip="">y</button>`,
})
class Ospite {}

describe('TooltipDirective', () => {
  it('mostra il tooltip di Bootstrap Italia al fuoco e lo collega con aria-describedby; Esc lo chiude', async () => {
    const f = TestBed.createComponent(Ospite);
    await f.whenStable();
    const b: HTMLButtonElement = f.nativeElement.querySelector('button');
    b.dispatchEvent(new FocusEvent('focusin'));
    await f.whenStable();
    const t = document.querySelector('.tooltip[role="tooltip"]')!;
    expect(t.querySelector('.tooltip-inner')!.textContent).toBe('Stampa');
    expect(b.getAttribute('aria-describedby')).toBe(t.id);
    b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await f.whenStable();
    expect(document.querySelector('.tooltip[role="tooltip"]')).toBeNull();
    expect(b.hasAttribute('aria-describedby')).toBe(false);
  });

  it('senza testo non compare', async () => {
    const f = TestBed.createComponent(Ospite);
    await f.whenStable();
    f.nativeElement.querySelector('.vuoto').dispatchEvent(new FocusEvent('focusin'));
    await f.whenStable();
    expect(document.querySelector('.tooltip[role="tooltip"]')).toBeNull();
  });
});
