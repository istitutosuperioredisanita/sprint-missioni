import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';

import { CampoComponent, nuovoIdCampo } from './campo.component';

const due = (n: number) => String(n).padStart(2, '0');

/** Data come valore di un input type="date" (aaaa-mm-gg, ora locale); vuoto se manca. */
export function comeValoreData(data: Date | null | undefined): string {
  return data instanceof Date && !isNaN(data.getTime()) ? `${data.getFullYear()}-${due(data.getMonth() + 1)}-${due(data.getDate())}` : '';
}

/** Valore di un input type="date" come Date a mezzanotte locale (null se vuoto o non valido). */
export function daValoreData(testo: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(testo ?? '');
  if (!m) return null;
  const data = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(data.getTime()) ? null : data;
}

/** Valore iniziale come Date: anche testo ISO, come arriva dal server. */
function comeData(valore: Date | string | null | undefined): Date | null {
  if (valore === null || valore === undefined || valore === '') return null;
  const data = valore instanceof Date ? valore : new Date(valore);
  return isNaN(data.getTime()) ? null : data;
}

function limite(valore: unknown): Date | undefined {
  return valore instanceof Date || typeof valore === 'string' ? (comeData(valore) ?? undefined) : undefined;
}

/**
 * Campo data di Bootstrap Italia: `input type="date"` nativo (.form-control) con il calendario del browser, al posto
 * del datepicker Material. Il valore e' una Date (mezzanotte locale) o null. Si usa con `[formField]` (signal forms)
 * oppure con `[(value)]` / `(valueChange)`; dentro app-campo prende l'etichetta del campo.
 */
@Component({
  selector: 'app-data',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'data' },
  template: `
    <input
      #controllo
      type="date"
      class="form-control"
      [id]="id"
      [attr.data-testid]="testid() || null"
      [attr.aria-describedby]="contenitore?.descrittoDa() ?? null"
      [attr.aria-invalid]="(invalid() && touched()) || contenitore?.errore() ? 'true' : null"
      [attr.aria-label]="contenitore?.etichetta() ? null : etichetta() || null"
      [class.is-invalid]="(invalid() && touched()) || !!contenitore?.errore()"
      [value]="testo()"
      [min]="testoMin()"
      [max]="testoMax()"
      [disabled]="disabled()"
      [readOnly]="readonly()"
      [required]="required()"
      (change)="cambia(controllo.value)"
      (blur)="touched.set(true)"
    />
  `,
  styles: `
    :host {
      display: block;
      flex: 1 1 auto;
      min-width: 0;
    }
    input {
      width: 100%;
    }
  `,
})
export class DataComponent implements FormValueControl<Date | null> {
  protected readonly contenitore = inject(CampoComponent, { optional: true });
  protected readonly id = nuovoIdCampo('data');

  readonly value = model<Date | null>(null);
  readonly touched = model(false);
  readonly disabled = input(false);
  readonly readonly = input(false);
  readonly required = input(false);
  readonly invalid = input(false);
  /** Data minima e massima (Date o testo ISO). */
  readonly min = input<Date | undefined, unknown>(undefined, { transform: limite });
  readonly max = input<Date | undefined, unknown>(undefined, { transform: limite });
  readonly testid = input('');
  /** Nome accessibile se il campo non e' dentro app-campo con un'etichetta. */
  readonly etichetta = input('');

  protected readonly testo = computed(() => comeValoreData(comeData(this.value())));
  protected readonly testoMin = computed(() => comeValoreData(this.min()) || null);
  protected readonly testoMax = computed(() => comeValoreData(this.max()) || null);

  constructor() {
    this.contenitore?.idControllo.set(this.id);
  }

  protected cambia(testo: string): void {
    this.value.set(daValoreData(testo));
  }
}
