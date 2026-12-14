import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Percorso dello sprite SVG delle icone di Bootstrap Italia (copiato dalla build, angular.json "assets"). */
export const SPRITE_BOOTSTRAP_ITALIA = 'bootstrap-italia/svg/sprites.svg';
/**
 * Sprite delle icone dell'applicazione ("mi-..."), nello stile di Bootstrap Italia, per i concetti che il suo set non
 * ha: patente, auto, percorso (src/main/webapp/images/icone-missioni.svg).
 */
export const SPRITE_MISSIONI = 'images/icone-missioni.svg';

/**
 * Corrispondenza fra i nomi delle icone usati dall'applicazione (quelli di Material Icons, rimasti come nomi
 * "logici" nei template, negli stati dei documenti e nei test) e le icone del set di Bootstrap Italia
 * (https://italia.github.io/bootstrap-italia/docs/utilities/icone/). Un nome non in elenco usa it-info-circle.
 */
export const ICONE_BOOTSTRAP_ITALIA: Readonly<Record<string, string>> = {
  account_balance_wallet: 'it-card',
  add: 'it-plus',
  add_circle: 'it-plus-circle',
  add_circle_outline: 'it-plus-circle',
  admin_panel_settings: 'it-settings',
  arrow_back: 'it-arrow-left',
  arrow_downward: 'it-arrow-down',
  arrow_forward: 'it-arrow-right',
  arrow_upward: 'it-arrow-up',
  attach_file: 'it-clip',
  block: 'it-ban',
  build: 'it-tool',
  campaign: 'it-horn',
  cancel: 'it-close-circle',
  car_rental: 'it-car',
  check: 'it-check',
  check_circle: 'it-check-circle',
  checklist: 'it-list',
  chevron_left: 'it-chevron-left',
  chevron_right: 'it-chevron-right',
  close: 'it-close-big',
  confirmation_number: 'it-file',
  badge: 'mi-patente',
  credit_card: 'it-card',
  dashboard: 'it-chart-line',
  delete: 'it-delete',
  directions_car: 'mi-auto',
  download: 'it-download',
  edit: 'it-pencil',
  edit_note: 'it-pencil',
  error: 'it-error',
  euro: 'it-card',
  event: 'it-calendar',
  expand_less: 'it-collapse',
  expand_more: 'it-expand',
  fact_check: 'it-check-circle',
  file_download: 'it-download',
  forward: 'it-arrow-right',
  forward_to_inbox: 'it-mail',
  help: 'it-help-circle',
  history: 'it-clock',
  history_edu: 'it-sign',
  home: 'it-pa',
  info: 'it-info-circle',
  list_alt: 'it-list',
  local_taxi: 'it-car',
  lock: 'it-locked',
  login: 'it-key',
  logout: 'it-logout',
  mail: 'it-mail',
  menu: 'it-burger',
  menu_book: 'it-note',
  monitor_heart: 'it-chart-line',
  more_vert: 'it-more-actions',
  notifications: 'it-horn',
  payments: 'it-card',
  person: 'it-user',
  print: 'it-print',
  priority_high: 'it-warning',
  quiz: 'it-help-circle',
  radio_button_unchecked: 'it-minus-circle',
  refresh: 'it-refresh',
  report: 'it-error',
  route: 'mi-percorso',
  save: 'it-check-circle',
  schedule: 'it-clock',
  search: 'it-search',
  search_off: 'it-search',
  send: 'it-arrow-right-circle',
  settings: 'it-settings',
  supervisor_account: 'it-user',
  sync_alt: 'it-exchange-circle',
  table_view: 'it-file-sheet',
  tag: 'it-bookmark',
  task_alt: 'it-check-circle',
  translate: 'it-comment',
  undo: 'it-restore',
  unfold_less: 'it-collapse',
  unfold_more: 'it-expand',
  upload: 'it-upload',
  verified: 'it-check-circle',
  view_list: 'it-list',
  visibility: 'it-password-visible',
  visibility_off: 'it-password-invisible',
  warning: 'it-warning-circle',
};

/** Nome dell'icona (Bootstrap Italia "it-..." o dell'applicazione "mi-...") per un nome logico, o gia' risolto. */
export function iconaBootstrapItalia(nome: string | null | undefined): string {
  if (!nome) return '';
  if (nome.startsWith('it-') || nome.startsWith('mi-')) return nome;
  return ICONE_BOOTSTRAP_ITALIA[nome] ?? 'it-info-circle';
}

/**
 * Icona SVG di Bootstrap Italia: `<app-icona nome="save" />` diventa
 * `<svg class="icon"><use href="bootstrap-italia/svg/sprites.svg#it-check-circle"/></svg>`.
 * Decorativa (aria-hidden): il significato e' nel testo del pulsante o nell'aria-label.
 * L'attributo data-icona riporta il nome logico (usato dai test e2e).
 */
@Component({
  selector: 'app-icona',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'icona',
    'aria-hidden': 'true',
    '[attr.data-icona]': 'nome()',
  },
  template: `
    @if (href(); as h) {
      <svg class="icon" [class]="classiSvg()" focusable="false"><use [attr.href]="h"></use></svg>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      vertical-align: -0.2em;
      flex-shrink: 0;
      width: 1.25em;
      height: 1.25em;
      line-height: 1;
    }
    svg.icon {
      width: 100%;
      height: 100%;
      fill: currentColor;
    }
  `,
})
export class IconaComponent {
  /** Nome logico (Material Icons) o nome Bootstrap Italia ("it-..."). */
  readonly nome = input<string | null | undefined>('');
  /** Classi Bootstrap Italia aggiuntive per lo svg (es. "icon-primary", "icon-white"). */
  readonly classi = input('');

  protected readonly href = computed(() => {
    const it = iconaBootstrapItalia(this.nome());
    if (!it) return '';
    return `${it.startsWith('mi-') ? SPRITE_MISSIONI : SPRITE_BOOTSTRAP_ITALIA}#${it}`;
  });
  protected readonly classiSvg = computed(() => `icon ${this.classi()}`.trim());
}
