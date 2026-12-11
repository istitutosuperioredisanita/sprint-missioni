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

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Elenco delle persone di una UO (o di un CDS) pronto per la ricerca per testo: per ogni persona tiene il testo
 * normalizzato (senza accenti e maiuscole) di cognome, nome, uid e matricola. Si costruisce una volta dall'elenco
 * JSON gia' in cache e poi risponde alle ricerche senza rileggere il JSON.
 */
public final class IndicePersone {
    /** Caratteri minimi della ricerca: si cerca gia' dalla prima lettera. */
    public static final int MINIMO_CARATTERI = 1;
    /** Le parole di questa lunghezza o piu' si cercano ovunque (cognome, nome, uid, matricola); le piu' corte solo all'inizio di cognome o nome. */
    static final int LUNGHEZZA_PAROLA_LIBERA = 3;

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final List<JsonNode> persone;
    private final List<String> cognomi;
    private final List<String> testi;
    private final List<String[]> paroleNome;

    private IndicePersone(List<JsonNode> persone, List<String> cognomi, List<String> testi, List<String[]> paroleNome) {
        this.persone = persone;
        this.cognomi = cognomi;
        this.testi = testi;
        this.paroleNome = paroleNome;
    }

    /** Costruisce l'indice dall'elenco JSON delle persone (array di oggetti con uid, nome, cognome, matricola). */
    public static IndicePersone da(String json) {
        List<JsonNode> persone = new ArrayList<>();
        List<String> cognomi = new ArrayList<>();
        List<String> testi = new ArrayList<>();
        List<String[]> paroleNome = new ArrayList<>();
        try {
            JsonNode radice = json == null || json.isBlank() ? null : MAPPER.readTree(json);
            if (radice != null && radice.isArray()) {
                for (JsonNode p : radice) {
                    String cognome = normalizza(p.path("cognome").asText(""));
                    String nome = normalizza(p.path("nome").asText(""));
                    persone.add(p);
                    cognomi.add(cognome);
                    paroleNome.add((cognome + ' ' + nome).trim().split("[^a-z0-9]+"));
                    testi.add(cognome + ' ' + normalizza(p.path("nome").asText("")) + ' ' + normalizza(p.path("uid").asText(""))
                        + ' ' + normalizza(p.path("matricola").asText("")));
                }
            }
        } catch (Exception e) {
            throw new IllegalArgumentException("Elenco delle persone non valido: " + e.getMessage(), e);
        }
        return new IndicePersone(persone, cognomi, testi, paroleNome);
    }

    public int size() {
        return persone.size();
    }

    /**
     * Persone che contengono tutte le parole cercate (in cognome, nome, uid o matricola). Prima quelle il cui cognome
     * inizia con la prima parola, poi le altre; al massimo {@code massimo}. Le parole di 1-2 lettere cercano solo
     * all'inizio di cognome o nome (con "a" non compaiono tutti quelli che hanno una a nell'uid).
     */
    public List<JsonNode> cerca(String ricerca, int massimo) {
        String q = normalizza(ricerca);
        List<JsonNode> risultati = new ArrayList<>();
        if (q.length() < MINIMO_CARATTERI || massimo <= 0) {
            return risultati;
        }
        String[] parole = q.split(" ");
        List<JsonNode> altri = new ArrayList<>();
        for (int i = 0; i < persone.size() && risultati.size() < massimo; i++) {
            String testo = testi.get(i);
            boolean tutte = true;
            for (String parola : parole) {
                if (!contiene(i, testo, parola)) {
                    tutte = false;
                    break;
                }
            }
            if (!tutte) continue;
            if (cognomi.get(i).startsWith(parole[0])) {
                risultati.add(persone.get(i));
            } else {
                altri.add(persone.get(i));
            }
        }
        for (JsonNode p : altri) {
            if (risultati.size() >= massimo) break;
            risultati.add(p);
        }
        return risultati;
    }

    /** Parola lunga: ovunque nel testo; parola corta (1-2 lettere): solo all'inizio di una parola del cognome o del nome. */
    private boolean contiene(int i, String testo, String parola) {
        if (parola.length() >= LUNGHEZZA_PAROLA_LIBERA) {
            return testo.contains(parola);
        }
        for (String nome : paroleNome.get(i)) {
            if (nome.startsWith(parola)) return true;
        }
        return false;
    }

    /** Minuscolo, senza accenti, con gli spazi ridotti a uno. */
    static String normalizza(String testo) {
        if (testo == null) return "";
        String senzaAccenti = Normalizer.normalize(testo, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return senzaAccenti.toLowerCase(Locale.ROOT).trim().replaceAll("\\s+", " ");
    }
}
