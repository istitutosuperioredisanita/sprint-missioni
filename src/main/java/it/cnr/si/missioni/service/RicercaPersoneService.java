/*
 *  Copyright (C) 2023  Consiglio Nazionale delle Ricerche
 *
 *      This program is free software: you can redistribute it and/or modify
 *      it under the terms of the GNU Affero General Public License as
 *      published by the Free Software Foundation, either version 3 of the
 *      License, or (at your option) any later version.
 *
 *      This program is distributed in the hope that it will be useful,
 *      but WITHOUT ANY WARRANTY; without even the implied warranty of
 *      MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *      GNU Affero General Public License for more details.
 *
 *      You should have received a copy of the GNU Affero General Public License
 *      along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

package it.cnr.si.missioni.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import it.cnr.si.missioni.awesome.exception.AwesomeException;
import it.cnr.si.missioni.util.CodiciErrore;
import it.cnr.si.missioni.util.Utility;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/**
 * Ricerca delle persone di una UO o di un CDS per testo, senza mandare al browser l'elenco intero.
 * Le UO grandi hanno migliaia di persone e il primo caricamento da ACE puo' superare i 10 secondi: qui l'elenco si
 * carica una volta sola (anche con piu' richieste insieme) e si tiene in memoria per qualche minuto; le ricerche
 * rispondono dall'indice in memoria. Il caricamento si puo' anche anticipare ("precarica") appena si sceglie la UO.
 */
@Service
public class RicercaPersoneService {
    private static final Logger log = LoggerFactory.getLogger(RicercaPersoneService.class);
    /** Per quanto tempo l'indice resta in memoria prima di rileggere l'elenco. */
    static final long DURATA_MS = 10 * 60 * 1000L;
    /** Risultati massimi di una ricerca. */
    public static final int MASSIMO_RISULTATI = 30;

    private final UoService uoService;
    private final LongSupplier orologio;
    private final Map<String, Voce> indici = new ConcurrentHashMap<>();
    private final ObjectMapper mapper = new ObjectMapper();

    /** Costruttore usato da Spring: con due costruttori va indicato quale (l'altro serve ai test con un orologio finto). */
    @Autowired
    public RicercaPersoneService(UoService uoService) {
        this(uoService, System::currentTimeMillis);
    }

    RicercaPersoneService(UoService uoService, LongSupplier orologio) {
        this.uoService = uoService;
        this.orologio = orologio;
    }

    /** Una voce per UO/CDS: il caricamento e' protetto cosi' che chi arriva mentre si carica aspetti lo stesso risultato. */
    private static final class Voce {
        volatile IndicePersone indice;
        volatile long scadenza;
    }

    /** Carica l'elenco in anticipo (non cerca niente). */
    public int precarica(String uo, String cds) {
        return indice(uo, cds).size();
    }

    /** Persone che corrispondono al testo, come array JSON; vuoto se il testo e' vuoto. */
    public String cerca(String uo, String cds, String testo) {
        if (testo == null || testo.trim().length() < IndicePersone.MINIMO_CARATTERI) {
            return "[]";
        }
        List<JsonNode> trovate = indice(uo, cds).cerca(testo, MASSIMO_RISULTATI);
        try {
            return mapper.writeValueAsString(trovate);
        } catch (Exception e) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Errore nella conversione del JSON dei risultati (" + Utility.getMessageException(e) + ").");
        }
    }

    private IndicePersone indice(String uo, String cds) {
        String chiave = cds != null ? "cds:" + cds : "uo:" + uo;
        Voce voce = indici.computeIfAbsent(chiave, k -> new Voce());
        IndicePersone pronto = voce.indice;
        if (pronto != null && orologio.getAsLong() < voce.scadenza) {
            return pronto;
        }
        synchronized (voce) { // un solo caricamento alla volta per UO: gli altri aspettano e riusano il risultato
            if (voce.indice != null && orologio.getAsLong() < voce.scadenza) {
                return voce.indice;
            }
            long inizio = orologio.getAsLong();
            IndicePersone nuovo = IndicePersone.da(uoService.getPersone(cds != null ? null : uo, cds));
            voce.indice = nuovo;
            voce.scadenza = orologio.getAsLong() + DURATA_MS;
            log.info("Elenco persone di {} caricato: {} persone in {} ms", chiave, nuovo.size(), orologio.getAsLong() - inizio);
            return nuovo;
        }
    }
}
