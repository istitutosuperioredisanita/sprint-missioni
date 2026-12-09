import { Injector, signal, Signal, WritableSignal } from '@angular/core';
import { FieldTree, form, SchemaPathTree } from '@angular/forms/signals';

import { DettaglioSpesa } from './dettagli-spesa.service';

/**
 * Dettaglio in modifica come lo vogliono i signal forms: i campi scritti a mano sono sempre presenti
 * (un campo assente non avrebbe un FieldTree a cui legare l'input).
 */
export type DettaglioForm = DettaglioSpesa & {
  dsSpesa: string;
  importoEuro: number | null;
  kmPercorsi: string;
  localitaSpostamento: string;
};

/** Riga in modifica (o nuova riga): la bozza e il form che la modifica. */
export interface EditorDettaglio {
  bozza: WritableSignal<DettaglioForm>;
  campi: FieldTree<DettaglioForm>;
}

/** Regole del form (campi bloccati, lunghezze...), con accesso alla bozza per le condizioni. */
export type RegoleDettaglio = (f: SchemaPathTree<DettaglioForm>, bozza: Signal<DettaglioForm>) => void;

export function dettaglioForm(d: DettaglioSpesa): DettaglioForm {
  return {
    ...d,
    dsSpesa: d.dsSpesa ?? '',
    importoEuro: d.importoEuro ?? null,
    kmPercorsi: d.kmPercorsi == null ? '' : String(d.kmPercorsi),
    localitaSpostamento: d.localitaSpostamento ?? '',
  };
}

/** Dettaglio da mandare al server: i testi lasciati vuoti tornano null, come se non fossero stati compilati. */
export function dettaglioDaForm(b: DettaglioForm): DettaglioSpesa {
  return {
    ...b,
    dsSpesa: b.dsSpesa === '' ? undefined : b.dsSpesa,
    kmPercorsi: b.kmPercorsi === '' ? null : b.kmPercorsi,
    localitaSpostamento: b.localitaSpostamento === '' ? null : b.localitaSpostamento,
  };
}

export function creaEditorDettaglio(d: DettaglioSpesa, injector: Injector, regole?: RegoleDettaglio): EditorDettaglio {
  const bozza = signal(dettaglioForm(d));
  const campi = form(bozza, (f) => regole?.(f, bozza), { injector });
  return { bozza, campi };
}
