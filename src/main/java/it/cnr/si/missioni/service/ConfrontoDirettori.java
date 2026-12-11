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

import it.cnr.si.missioni.util.data.Uo;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Confronto tra i direttori delle UO scritti nella tabella DATI_UO e quelli restituiti da ACE.
 * Non scrive niente e non conosce ne' ACE ne' il database: riceve chi legge il direttore e restituisce l'esito
 * per ogni UO, cosi' si prova senza servizi esterni.
 * <p>
 * Regole:
 * <ul>
 *   <li>ACE non risponde (o risponde vuoto): si tiene il direttore che c'e' (SENZA_RISPOSTA); non si svuota mai;</li>
 *   <li>l'UO non aveva direttore e ACE ne da' uno: AGGIUNTO;</li>
 *   <li>il direttore e' diverso (senza contare maiuscole e spazi): AGGIORNATO;</li>
 *   <li>errore nella lettura: ERRORE, la UO non viene toccata e le altre continuano.</li>
 * </ul>
 */
public final class ConfrontoDirettori {

    public enum Tipo {INVARIATO, AGGIORNATO, AGGIUNTO, SENZA_RISPOSTA, ERRORE}

    /** Chi legge il direttore (email) di una UO, dato il suo codice come sta in DATI_UO (es. 000009). */
    @FunctionalInterface
    public interface LettoreDirettore {
        String direttore(String codiceUo) throws Exception;
    }

    public record Esito(String codiceUo, Tipo tipo, String prima, String dopo, String errore) {
    }

    private ConfrontoDirettori() {
    }

    public static List<Esito> confronta(List<Uo> uo, LettoreDirettore lettore) {
        List<Esito> esiti = new ArrayList<>();
        for (Uo u : uo) {
            String codice = u.getCodiceUo();
            String prima = normalizza(u.getUidDirettore());
            String daAce;
            try {
                daAce = normalizza(lettore.direttore(codice));
            } catch (Exception e) {
                esiti.add(new Esito(codice, Tipo.ERRORE, prima, null, e.getClass().getSimpleName() + ": " + e.getMessage()));
                continue;
            }
            if (daAce == null) {
                esiti.add(new Esito(codice, Tipo.SENZA_RISPOSTA, prima, null, null));
            } else if (prima == null) {
                esiti.add(new Esito(codice, Tipo.AGGIUNTO, null, daAce, null));
            } else if (prima.equals(daAce)) {
                esiti.add(new Esito(codice, Tipo.INVARIATO, prima, daAce, null));
            } else {
                esiti.add(new Esito(codice, Tipo.AGGIORNATO, prima, daAce, null));
            }
        }
        return esiti;
    }

    /** Le UO da scrivere in tabella: codice UO -> nuovo direttore. */
    public static Map<String, String> daScrivere(List<Esito> esiti) {
        Map<String, String> m = new LinkedHashMap<>();
        for (Esito e : esiti) {
            if (e.tipo() == Tipo.AGGIORNATO || e.tipo() == Tipo.AGGIUNTO) {
                m.put(e.codiceUo(), e.dopo());
            }
        }
        return m;
    }

    /** Vero se ogni lettura e' fallita: ACE (o SIGLA) non e' raggiungibile e non si deve toccare niente. */
    public static boolean tuttiInErrore(List<Esito> esiti) {
        return !esiti.isEmpty() && esiti.stream().allMatch(e -> e.tipo() == Tipo.ERRORE);
    }

    public static long conta(List<Esito> esiti, Tipo tipo) {
        return esiti.stream().filter(e -> e.tipo() == tipo).count();
    }

    static String normalizza(String s) {
        if (s == null) {
            return null;
        }
        String t = s.trim().toLowerCase();
        return t.isEmpty() ? null : t;
    }
}
