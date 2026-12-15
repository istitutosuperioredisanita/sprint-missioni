import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  Directive,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  TemplateRef,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';

import { nuovoIdCampo } from './campo.component';

/** Voce dell'elenco dei suggerimenti (role="option"); `disabilitato` per le righe informative. */
@Directive({
  selector: 'li[appSuggerimento]',
  host: {
    role: 'option',
    class: 'suggerimento',
    '[id]': 'id',
    '[class.suggerimento--attivo]': 'attivo()',
    '[class.suggerimento--disabilitato]': 'disabilitato()',
    '[attr.aria-selected]': 'attivo()',
    '[attr.aria-disabled]': 'disabilitato() || null',
    '(mousedown)': '$event.preventDefault()',
    '(click)': 'elenco.scegli(this)',
  },
})
export class SuggerimentoDirective {
  protected readonly elenco = inject(SuggerimentiComponent);
  readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly id = nuovoIdCampo('suggerimento');
  /** Valore restituito scegliendo la voce. */
  readonly appSuggerimento = input<unknown>(undefined);
  readonly disabilitato = input(false, { transform: booleanAttribute });
  readonly attivo = computed(() => this.elenco.attiva() === this);

  testo(): string {
    return this.elemento.textContent?.trim() ?? '';
  }
}

/**
 * Elenco dei suggerimenti sotto un campo di testo, con l'aspetto dell'autocomplete di Bootstrap Italia
 * (.autocomplete-list): `<input appCampo [appSuggerimentiPer]="elenco">` e
 * `<app-suggerimenti #elenco (scelto)="..."> <li appSuggerimento [appSuggerimento]="v">...</li> </app-suggerimenti>`.
 * Ruoli ARIA combobox/listbox/option; frecce, Invio ed Esc da tastiera. Lo apre AperturaSuggerimentiDirective.
 */
@Component({
  selector: 'app-suggerimenti',
  exportAs: 'appSuggerimenti',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #elenco>
      <ul class="autocomplete-list suggerimenti" role="listbox" [id]="id" [attr.aria-label]="etichetta() || null" [hidden]="!voci().length">
        <ng-content />
      </ul>
    </ng-template>
  `,
})
export class SuggerimentiComponent {
  readonly id = nuovoIdCampo('suggerimenti');
  readonly etichetta = input('');
  readonly scelto = output<unknown>();
  readonly chiuso = output<void>();

  readonly voci = contentChildren(SuggerimentoDirective, { descendants: true });
  readonly attiva = signal<SuggerimentoDirective | null>(null);
  readonly modello = viewChild.required<TemplateRef<unknown>>('elenco');
  /** Campo che ha aperto l'elenco: si chiude dopo la scelta. */
  campo: AperturaSuggerimentiDirective | null = null;

  private readonly sceglibili = computed(() => this.voci().filter((v) => !v.disabilitato()));

  scegli(voce: SuggerimentoDirective): void {
    if (voce.disabilitato()) return;
    this.scelto.emit(voce.appSuggerimento());
    this.campo?.chiudi();
  }

  sposta(passo: 1 | -1): void {
    const voci = this.sceglibili();
    if (!voci.length) return;
    const i = voci.indexOf(this.attiva()!);
    const prossima = voci[i < 0 ? (passo > 0 ? 0 : voci.length - 1) : (i + passo + voci.length) % voci.length];
    this.attiva.set(prossima);
    prossima.elemento.scrollIntoView({ block: 'nearest' });
  }
}

/** Apre l'elenco dei suggerimenti sotto il campo (Overlay di Angular CDK), a ogni lettera e al fuoco. */
@Directive({
  selector: 'input[appSuggerimentiPer]',
  host: {
    role: 'combobox',
    autocomplete: 'off',
    'aria-autocomplete': 'list',
    '[attr.aria-expanded]': 'aperto()',
    '[attr.aria-controls]': 'appSuggerimentiPer().id',
    '[attr.aria-activedescendant]': 'appSuggerimentiPer().attiva()?.id ?? null',
    '(focus)': 'apri()',
    '(click)': 'apri()',
    '(input)': 'apri()',
    '(blur)': 'chiudi()',
    '(keydown)': 'tasto($event)',
  },
})
export class AperturaSuggerimentiDirective implements OnDestroy {
  private readonly overlay = inject(Overlay);
  private readonly vcr = inject(ViewContainerRef);
  private readonly campo = inject<ElementRef<HTMLInputElement>>(ElementRef);
  readonly appSuggerimentiPer = input.required<SuggerimentiComponent>();
  readonly aperto = signal(false);
  private ref: OverlayRef | undefined;

  apri(): void {
    const elenco = this.appSuggerimentiPer();
    if (this.campo.nativeElement.disabled || this.campo.nativeElement.readOnly) return;
    elenco.campo = this;
    const ref = (this.ref ??= this.crea());
    ref.updateSize({ width: this.campo.nativeElement.getBoundingClientRect().width });
    if (!ref.hasAttached()) ref.attach(new TemplatePortal(elenco.modello(), this.vcr));
    ref.updatePosition();
    elenco.attiva.set(null);
    this.aperto.set(true);
  }

  chiudi(): void {
    if (!this.aperto()) return;
    this.ref?.detach();
    this.aperto.set(false);
    this.appSuggerimentiPer().attiva.set(null);
    this.appSuggerimentiPer().chiuso.emit();
  }

  protected tasto(e: KeyboardEvent): void {
    const elenco = this.appSuggerimentiPer();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.aperto()) this.apri();
      elenco.sposta(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter' && this.aperto() && elenco.attiva()) {
      e.preventDefault();
      elenco.scegli(elenco.attiva()!);
    } else if (e.key === 'Escape' && this.aperto()) {
      e.preventDefault();
      e.stopPropagation();
      this.chiudi();
    } else if (e.key === 'Tab') {
      this.chiudi();
    }
  }

  private crea(): OverlayRef {
    return this.overlay.create({
      positionStrategy: this.overlay
        .position()
        .flexibleConnectedTo(this.campo)
        .withPositions([
          { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' },
          { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
        ])
        .withFlexibleDimensions(false)
        .withPush(false),
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
      panelClass: 'suggerimenti-pannello',
    });
  }

  ngOnDestroy(): void {
    this.ref?.dispose();
  }
}
