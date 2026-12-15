import { ChangeDetectionStrategy, Component, Directive, ElementRef, inject, input, OnDestroy, signal } from '@angular/core';
import { ConnectedPosition, Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';

let prossimoId = 0;

/** Riquadro del tooltip: markup del tooltip di Bootstrap Italia (.tooltip, .tooltip-arrow, .tooltip-inner). */
@Component({
  selector: 'app-tooltip-riquadro',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'tooltip',
    class: 'tooltip show',
    '[class.bs-tooltip-top]': "lato() === 'sopra'",
    '[class.bs-tooltip-bottom]': "lato() === 'sotto'",
    '[id]': 'id',
  },
  template: `<div class="tooltip-arrow"></div><div class="tooltip-inner">{{ testo() }}</div>`,
  styles: `
    :host {
      position: relative;
      display: block;
      pointer-events: none;
    }
    .tooltip-arrow {
      left: 50%;
      transform: translateX(-50%);
    }
  `,
})
export class TooltipRiquadroComponent {
  id = '';
  readonly testo = signal('');
  readonly lato = signal<'sopra' | 'sotto'>('sopra');
}

const POSIZIONI: ConnectedPosition[] = [
  { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -4, panelClass: 'tooltip-sopra' },
  { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 4, panelClass: 'tooltip-sotto' },
];

/**
 * Tooltip di Bootstrap Italia senza il suo script: compare al passaggio del mouse o al fuoco da tastiera (dopo
 * `appTooltipRitardo` millisecondi), sopra l'elemento o sotto se manca spazio, e sparisce con Esc. Il testo descrive
 * l'elemento (aria-describedby). Posizionamento con l'Overlay di Angular CDK.
 */
@Directive({
  selector: '[appTooltip]',
  host: {
    '(mouseenter)': 'programma()',
    '(focusin)': 'programma()',
    '(mouseleave)': 'nascondi()',
    '(focusout)': 'nascondi()',
    '(click)': 'nascondi()',
    '(keydown.escape)': 'nascondi()',
    '[attr.aria-describedby]': 'aperto() ? id : null',
  },
})
export class TooltipDirective implements OnDestroy {
  private readonly overlay = inject(Overlay);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Testo del tooltip; vuoto: nessun tooltip. */
  readonly appTooltip = input<string | null | undefined>('');
  /** Attesa prima di mostrarlo, in millisecondi. */
  readonly appTooltipRitardo = input(0, { transform: (v: number | string) => Number(v) || 0 });

  protected readonly id = `tooltip-${prossimoId++}`;
  protected readonly aperto = signal(false);
  private ref: OverlayRef | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private riquadro: TooltipRiquadroComponent | undefined;
  private lato: 'sopra' | 'sotto' = 'sopra';

  protected programma(): void {
    clearTimeout(this.timer);
    if (!this.appTooltip()) return;
    const ritardo = this.appTooltipRitardo();
    if (ritardo > 0) this.timer = setTimeout(() => this.mostra(), ritardo);
    else this.mostra();
  }

  private mostra(): void {
    const testo = this.appTooltip();
    if (!testo || this.ref?.hasAttached()) return;
    const ref = (this.ref ??= this.crea());
    const riquadro = ref.attach(new ComponentPortal(TooltipRiquadroComponent)).instance;
    riquadro.id = this.id;
    riquadro.testo.set(testo);
    riquadro.lato.set(this.lato);
    this.riquadro = riquadro;
    this.aperto.set(true);
  }

  /** Overlay del tooltip, creato al primo uso: sopra l'elemento, sotto se manca spazio. */
  private crea(): OverlayRef {
    const strategia = this.overlay
      .position()
      .flexibleConnectedTo(this.elemento)
      .withPositions(POSIZIONI)
      .withFlexibleDimensions(false)
      .withViewportMargin(8)
      .withPush(true);
    strategia.positionChanges.subscribe((c) => {
      this.lato = c.connectionPair.originY === 'top' ? 'sopra' : 'sotto';
      this.riquadro?.lato.set(this.lato);
    });
    return this.overlay.create({ positionStrategy: strategia, scrollStrategy: this.overlay.scrollStrategies.close(), panelClass: 'tooltip-pannello' });
  }

  nascondi(): void {
    clearTimeout(this.timer);
    this.ref?.detach();
    this.riquadro = undefined;
    this.aperto.set(false);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
    this.ref?.dispose();
  }
}
