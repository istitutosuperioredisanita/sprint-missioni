import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, input } from '@angular/core';
import { DialogRef } from '@angular/cdk/dialog';

import { IconaComponent } from '../../shared/icona/icona.component';

/**
 * Cornice di una finestra di dialogo con il markup della modale di Bootstrap Italia (.modal-dialog, .modal-content,
 * .modal-header, .modal-body, .modal-footer). Il comportamento (apertura, fuoco, Esc, sfondo) e' del Dialog di
 * Angular CDK, senza stili propri: lo script di Bootstrap Italia non si usa.
 *
 * Contenuto: il corpo e' il contenuto proiettato; i pulsanti vanno in un elemento con l'attributo `finestra-azioni`,
 * un'icona davanti al titolo in un elemento con `finestra-icona`.
 */
@Component({
  selector: 'app-finestra',
  imports: [IconaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'modal-dialog modal-dialog-scrollable', role: 'document' },
  template: `
    <div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title h5 finestra__titolo" [id]="idTitolo()">
          <ng-content select="[finestra-icona]" />
          <span [innerHTML]="titolo()"></span>
        </h2>
        @if (chiudibile()) {
          <button type="button" class="btn btn-icona finestra__chiudi" [attr.data-testid]="testidChiudi()" aria-label="Chiudi" (click)="chiudi()">
            <app-icona nome="close" />
          </button>
        }
      </div>
      <div class="modal-body">
        <ng-content />
      </div>
      <div class="modal-footer finestra__azioni">
        <ng-content select="[finestra-azioni]" />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      max-width: none;
      margin: 0;
      pointer-events: auto;
    }
    .modal-content {
      max-height: calc(100vh - 32px);
    }
    .finestra__titolo {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0;
      padding-right: 8px;
      font-size: 1.5rem;
      line-height: 2rem;
      font-weight: 600;
      color: #1a1c20;
    }
    .modal-header {
      align-items: flex-start;
    }
    .finestra__chiudi {
      flex: none;
      margin: -4px -8px 0 auto;
    }
    .modal-body {
      overflow-y: auto;
      overflow-wrap: anywhere;
    }
    .finestra__azioni {
      gap: 8px;
      justify-content: flex-end;
    }
    .finestra__azioni:not(:has(> *)) {
      display: none;
    }
  `,
})
export class FinestraComponent {
  private readonly ref = inject(DialogRef, { optional: true });
  private static prossimo = 0;

  /** Titolo; puo' contenere HTML semplice, come i messaggi. */
  readonly titolo = input('');
  readonly chiudibile = input(true);
  readonly testidChiudi = input<string | null>(null);
  readonly idTitolo = input(`finestra-titolo-${FinestraComponent.prossimo++}`);

  constructor() {
    // la finestra (role="dialog" del contenitore CDK) prende il nome dal titolo
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      const finestra = host.closest('[role="dialog"], [role="alertdialog"]');
      if (finestra && !finestra.getAttribute('aria-labelledby')) finestra.setAttribute('aria-labelledby', this.idTitolo());
    });
  }

  chiudi(): void {
    this.ref?.close();
  }
}
