import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  WritableSignal,
  computed,
  inject,
  signal,
} from "@angular/core";
import {
  FieldTree,
  FormField,
  disabled,
  form,
  maxLength,
  validate,
} from "@angular/forms/signals";
import { TooltipDirective } from "../../shared/tooltip/tooltip.directive";
import { TranslatePipe } from "@ngx-translate/core";

import { isApplicationError } from "../../core/http/app-error.interceptor";
import { AccountUtente } from "../../core/modelli/modelli";
import { UiService } from "../../core/ui/ui.service";
import { UtenteLavoroComponent } from "../../shared/utente-lavoro/utente-lavoro.component";
import {
  AnagraficheService,
  AutoPropria,
  normalizzaTarga,
  targaValida,
} from "./anagrafiche.service";
import { IconaComponent } from "../../shared/icona/icona.component";
import { CaricamentoComponent } from '../../shared/caricamento/caricamento.component';
import { CAMPI } from '../../shared/campo';
import { TracciaModificheDirective } from '../../shared/form/traccia-modifiche.directive';
import { ModificheService } from '../../core/routing/modifiche-non-salvate';

/** Campi modificabili in linea. */
interface ValoriAuto {
  marca: string;
  modello: string;
  targa: string;
  polizzaAssicurativa: string;
}

/** Modifica in corso di una riga: i valori, il loro form e lo stato della ricerca per targa. */
interface EditorAuto {
  valori: WritableSignal<ValoriAuto>;
  modulo: FieldTree<ValoriAuto>;
  /** Marca, modello e polizza presi da un'auto gia' registrata con la stessa targa: non modificabili. */
  datiDaTarga: WritableSignal<boolean>;
  targaSegnalata?: string;
}

/**
 * Riga della tabella: l'auto salvata e, mentre la si modifica, il suo editor. "Annulla" scarta l'editor,
 * quindi i valori dell'auto restano quelli di prima senza bisogno di una copia di riserva.
 */
interface Riga {
  auto: AutoPropria;
  isNew: boolean;
  editor?: EditorAuto;
}

/**
 * Auto proprie del dipendente (rotta '#/autoPropria'), con modifica in linea.
 */
@Component({
  selector: "app-auto-propria",
  imports: [
    IconaComponent,
    FormField,
    ...CAMPI, TracciaModificheDirective,
    CaricamentoComponent,
    TooltipDirective,
    TranslatePipe,
    UtenteLavoroComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./auto-propria.component.html",
  styleUrl: "./anagrafiche.scss",
})
export class AutoPropriaComponent {
  private readonly service = inject(AnagraficheService);
  private readonly ui = inject(UiService);
  private readonly modifiche = inject(ModificheService);
  private readonly injector = inject(Injector);

  readonly columns = [
    "marca",
    "modello",
    "targa",
    "polizzaAssicurativa",
    "azioni",
  ];
  readonly utente = signal<AccountUtente | null>(null);
  readonly loading = signal(false);
  readonly righe = signal<Riga[]>([]);
  /** undefined finche' la verifica non e' conclusa. */
  readonly patenteInserita = signal<boolean | undefined>(undefined);
  readonly adding = computed(() => this.righe().some((r) => r.isNew));
  readonly targaValida = targaValida;

  selectUtente(account: AccountUtente | null): void {
    this.utente.set(account);
    this.righe.set([]);
    this.patenteInserita.set(undefined);
    if (!account) return;
    this.loading.set(true);
    this.service.getAutoProprie(account.login).subscribe({
      next: (autos) => {
        this.righe.set(autos.map((auto) => ({ auto, isNew: false })));
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    // senza i dati della patente non si possono inserire le auto proprie
    this.service.getDatiPatente(account.login).subscribe({
      next: (patente) => {
        this.patenteInserita.set(!!patente?.id);
        if (!patente?.id)
          this.ui.message(
            "Per inserire un'auto propria è prima necessario inserire i dati della patente.",
          );
      },
      error: () => this.patenteInserita.set(false),
    });
  }

  add(): void {
    const account = this.utente();
    if (!account || this.adding()) return;
    const auto: AutoPropria = { uid: account.login };
    this.righe.update((r) => [
      ...r,
      { auto, isNew: true, editor: this.creaEditor(auto) },
    ]);
  }

  edit(riga: Riga): void {
    riga.editor = this.creaEditor(riga.auto);
    this.refresh();
  }

  undo(riga: Riga): void {
    if (riga.isNew) {
      this.righe.update((r) => r.filter((x) => x !== riga));
      return;
    }
    riga.editor = undefined;
    this.refresh();
  }

  canSave(riga: Riga): boolean {
    return !!riga.editor?.modulo().valid();
  }

  save(riga: Riga): void {
    const account = this.utente();
    if (!account || !riga.editor || !this.canSave(riga)) return;
    const auto: AutoPropria = {
      ...riga.auto,
      ...riga.editor.valori(),
      uid: account.login,
    };
    const request = riga.isNew
      ? this.service.addAutoPropria(auto)
      : this.service.modifyAutoPropria(auto);
    request.subscribe({
      next: (saved) => {
        riga.auto =
          saved && typeof saved === "object" && Object.keys(saved).length
            ? saved
            : auto;
        riga.editor = undefined;
        riga.isNew = false;
        this.refresh();
        this.modifiche.salvate();
        this.ui.ok_message("Auto propria salvata.");
      },
      error: (err) => {
        if (!isApplicationError(err))
          this.ui.error(
            "Errore: le informazioni dell'auto propria non sono state salvate.",
          );
      },
    });
  }

  confirmDelete(riga: Riga): void {
    const id = riga.auto.id;
    if (id == null) return;
    this.ui.confirmCRUD(
      `Confermi l'eliminazione dell'auto ${riga.auto.marca} - ${riga.auto.modello}?`,
      () =>
        this.service.deleteAutoPropria(id).subscribe({
          next: () => {
            this.righe.update((r) => r.filter((x) => x !== riga));
            this.modifiche.salvate();
            this.ui.ok_message("Auto propria eliminata.");
          },
          error: (err) => {
            if (!isApplicationError(err))
              this.ui.error("Errore: l'auto propria non è stata eliminata.");
          },
        }),
    );
  }

  /**
   * Se la targa e' gia' registrata (anche da un altro dipendente) marca, modello e polizza
   * vengono precompilati con i dati dell'auto registrata e bloccati.
   * La targa arriva dall'evento 'input', cosi' non si dipende dall'ordine con cui il campo aggiorna il modello.
   */
  cercaDatiTarga(riga: Riga, testo: string): void {
    const editor = riga.editor;
    if (!editor) return;
    if (!targaValida(testo)) {
      this.sbloccaDatiTarga(editor);
      return;
    }
    const targa = normalizzaTarga(testo);
    this.service.getAutoByTarga(targa).subscribe((dati) => {
      if (
        riga.editor !== editor ||
        normalizzaTarga(editor.valori().targa) !== targa
      )
        return; // nel frattempo e' cambiata
      if (dati.marca) {
        editor.valori.update((v) => ({
          ...v,
          marca: dati.marca ?? "",
          modello: dati.modello ?? "",
          polizzaAssicurativa: dati.polizzaAssicurativa ?? "",
        }));
        editor.datiDaTarga.set(true);
        if (editor.targaSegnalata !== targa) {
          editor.targaSegnalata = targa;
          this.ui.message(
            `La targa ${targa} appartiene già a un'auto esistente: marca, modello e polizza assicurativa sono stati sostituiti con i dati dell'auto registrata e non sono modificabili.`,
          );
        }
      } else {
        this.sbloccaDatiTarga(editor);
      }
    });
  }

  private sbloccaDatiTarga(editor: EditorAuto): void {
    if (editor.datiDaTarga()) {
      editor.valori.update((v) => ({
        ...v,
        marca: "",
        modello: "",
        polizzaAssicurativa: "",
      }));
      editor.datiDaTarga.set(false);
      editor.targaSegnalata = undefined;
    }
  }

  /**
   * Editor della riga: marca, modello e polizza obbligatori (spazi esclusi), al massimo 50/100/100 caratteri,
   * bloccati se presi da un'auto gia' registrata; targa obbligatoria e nel formato italiano.
   */
  private creaEditor(auto: AutoPropria): EditorAuto {
    const datiDaTarga = signal(false);
    const valori = signal<ValoriAuto>({
      marca: auto.marca ?? "",
      modello: auto.modello ?? "",
      targa: auto.targa ?? "",
      polizzaAssicurativa: auto.polizzaAssicurativa ?? "",
    });
    const modulo = form(
      valori,
      (campi) => {
        for (const [campo, massimo] of [
          [campi.marca, 50],
          [campi.modello, 100],
          [campi.polizzaAssicurativa, 100],
        ] as const) {
          validate(campo, ({ value }) =>
            value().trim() ? null : { kind: "required" },
          );
          maxLength(campo, massimo);
          disabled(campo, () => datiDaTarga());
        }
        validate(campi.targa, ({ value }) =>
          targaValida(value()) ? null : { kind: "pattern" },
        );
        maxLength(campi.targa, 50);
      },
      { injector: this.injector },
    );
    return { valori, modulo, datiDaTarga };
  }

  /** Le righe sono modificate sul posto: un nuovo array aggiorna tabella e OnPush. */
  private refresh(): void {
    this.righe.update((r) => [...r]);
  }
}
