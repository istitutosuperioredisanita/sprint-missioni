import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { DataItPipe } from '../../core/date/date-utils.service';
import { AllegatiOrdineComponent } from '../allegati-ordine/allegati-ordine.component';
import { IconaComponent } from '../icona/icona.component';
import { ScheletroComponent } from '../scheletro/scheletro.component';
import { IntestazioneDocumentoComponent } from '../stato-documento/intestazione-documento.component';

/** Riga dell'elenco come la legge l'anteprima: numero, data e stati per l'intestazione. */
export interface DocumentoAnteprima {
  id: number;
  anno?: number;
  numero?: number;
  dataInserimento?: string;
  stato?: string;
  decodeStato?: string;
  statoFlusso?: string;
  decodeStatoFlusso?: string;
}

/** Voce dell'anteprima: etichetta (chiave di traduzione) e valore gia' pronto o data da formattare. */
export interface VoceAnteprima {
  etichetta: string;
  valore: unknown;
  tipo?: 'testo' | 'numero' | 'data' | 'dataOra' | 'stato';
}

export interface DatiAnteprima {
  /** Tipo del documento, es. "Ordine di missione". */
  tipo: string;
  documento: DocumentoAnteprima;
  voci: VoceAnteprima[];
  /** URL dell'elenco degli allegati (senza id); senza, la sezione non c'e'. */
  urlAllegati: string | null;
  stampabile: boolean;
}

/** Azione scelta nell'anteprima; chiusa senza scelta: undefined. */
export type AzioneAnteprima = 'apri' | 'stampa';

/**
 * Anteprima di un documento dell'elenco in un pannello laterale (Dialog di Angular CDK a destra): intestazione con
 * stato e percorso come nella pagina del documento, i dati della riga e gli allegati, caricati solo quando il
 * pannello e' fermo (@defer). "Apri" e "Stampa" chiudono il pannello e passano la scelta all'elenco.
 */
@Component({
  selector: 'app-anteprima-documento',
  imports: [IntestazioneDocumentoComponent, AllegatiOrdineComponent, IconaComponent, ScheletroComponent, DataItPipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'anteprima', 'data-testid': 'anteprima' },
  templateUrl: './anteprima-documento.component.html',
})
export class AnteprimaDocumentoComponent {
  protected readonly dati = inject<DatiAnteprima>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<AzioneAnteprima>>(DialogRef);

  protected readonly titolo = computed(() => {
    const d = this.dati.documento;
    return [d.anno, d.numero].filter((x) => x != null).join(' / ');
  });
  /** Voci con un valore (le colonne vuote non occupano spazio). */
  protected readonly voci = computed(() => this.dati.voci.filter((v) => v.valore !== null && v.valore !== undefined && v.valore !== ''));
}
