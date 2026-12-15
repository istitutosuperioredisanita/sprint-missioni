import { ChangeDetectionStrategy, Component, inject, input, signal, TemplateRef, viewChild } from '@angular/core';
import { Dialog } from '@angular/cdk/dialog';

import { FinestraComponent } from '../../../core/ui/finestra.component';
import { TooltipDirective } from '../../../shared/tooltip/tooltip.directive';
import { TranslatePipe } from '@ngx-translate/core';

import { UiService } from '../../../core/ui/ui.service';
import { SiglaOrdineService } from './sigla-ordine.service';
import { IconaComponent } from '../../../shared/icona/icona.component';

/**
 * Pulsante "Info disponibilita'" dell'impegno con la sua finestra
 * (controlli di congruenza fondi/anno e ricerche SIGLA).
 */
@Component({
  selector: 'app-impegno-info',
  imports: [IconaComponent, FinestraComponent, TooltipDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button class="btn btn-icona" type="button" data-testid="info-impegno" [disabled]="!annoImpegno() || !numero()" (click)="verifica()"
            [appTooltip]="'missione.form.info-disponibilita' | translate" [attr.aria-label]="'missione.form.info-disponibilita' | translate">
      <app-icona nome="info" />
    </button>
    <ng-template #finestra>
      <app-finestra #f [titolo]="'missione.form.info-disponibilita' | translate">
        <div data-testid="finestra-impegno">
          <p>
            <strong>{{ 'modal-dettagli-impegno.anno' | translate }}</strong>: {{ annoImpegno() }}
            &nbsp; <strong>{{ 'modal-dettagli-impegno.numero' | translate }}</strong>: {{ numero() }}
          </p>
          <p><strong>{{ 'modal-dettagli-impegno.descrizione' | translate }}</strong>: {{ descrizione() }}</p>
          @if (gae()) {
            <p><strong>{{ 'modal-dettagli-impegno.gae' | translate }}</strong>: {{ gae() }}</p>
          }
          <p><strong>{{ 'modal-dettagli-impegno.disponibilita' | translate }}</strong>: {{ disponibilita() }}</p>
          @if (statoImpegno()) {
            <p>
              <strong>{{ 'modal-dettagli-impegno.stato' | translate }}</strong>:
              <span class="stato">{{ statoImpegno()!.toLowerCase() }}</span>
            </p>
          }
        </div>
        <div finestra-azioni>
          <button class="btn btn-outline-primary btn-xs" type="button" (click)="f.chiudi()">{{ 'global.button.close' | translate }}</button>
        </div>
      </app-finestra>
    </ng-template>
  `,
  styles: `
    .stato {
      text-transform: capitalize;
    }
  `,
})
export class ImpegnoInfoComponent {
  private readonly sigla = inject(SiglaOrdineService);
  private readonly dialog = inject(Dialog);
  private readonly ui = inject(UiService);

  readonly fondi = input<string | undefined>();
  readonly anno = input<number | undefined>();
  readonly cds = input<string | null | undefined>();
  readonly uo = input<string | null | undefined>();
  readonly gae = input<string | null | undefined>();
  readonly annoImpegno = input<number | null | undefined>();
  readonly numero = input<number | null | undefined>();

  private readonly finestra = viewChild.required<TemplateRef<unknown>>('finestra');
  readonly descrizione = signal<string | undefined>(undefined);
  readonly disponibilita = signal('');
  readonly statoImpegno = signal<string | null>(null);

  verifica(): void {
    const annoImpegno = this.annoImpegno();
    const numero = this.numero();
    const anno = this.anno();
    const fondi = this.fondi();
    if (!annoImpegno || !numero) return;
    if (fondi && fondi === 'C' && anno != annoImpegno) {
      this.ui.error('Incongruenza tra fondi e anno impegno');
    } else if (fondi && fondi === 'R' && anno! <= annoImpegno) {
      this.ui.error('Incongruenza tra fondi e anno impegno');
    } else {
      this.sigla.impegno(anno!, this.cds()!, this.uo()!, annoImpegno, numero, this.gae()).subscribe((elementi) => {
        if (!elementi) return;
        const i = elementi[0];
        if (!i) {
          this.ui.error('Impegno non esistente');
          return;
        }
        this.descrizione.set(i.dsObbligazione);
        this.statoImpegno.set(null);
        this.sigla.statoImpegno(i).subscribe((s) => this.statoImpegno.set(s));
        const d =
          i.esercizio === i.esercizioOriginale
            ? (i.imScadenzaComp as number) - (i.imAssociatoDocAmmComp as number)
            : (i.imScadenzaRes as number) - (i.imAssociatoDocAmmRes as number);
        this.disponibilita.set(d.toString().replace('.', ','));
        this.dialog.open(this.finestra(), { width: 'min(480px, calc(100vw - 32px))', panelClass: 'finestra-pannello' });
      });
    }
  }
}
