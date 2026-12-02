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
 *
 *
 */

package it.cnr.si.missioni.util;

import it.cnr.si.missioni.awesome.exception.AwesomeException;

import java.util.regex.Pattern;

public final class FormatiDocumenti {

    // targa automobile: AA123BB (senza le lettere I O Q U)
    private static final Pattern TARGA = Pattern.compile("[A-HJ-NP-TV-Z]{2}[0-9]{3}[A-HJ-NP-TV-Z]{2}");

    // MI1234567A (2 lettere, 7 cifre, 1 lettera) | U1A234567B (Motorizzazione)
    private static final Pattern PATENTE = Pattern.compile(
            "[A-Z]{2}[0-9]{7}[A-Z]|U[0-9][A-Z0-9]{7}[A-Z]");

    private FormatiDocumenti() {
    }

    public static String normalizza(String valore) {
        return valore == null ? null : valore.replaceAll("[\\s.\\-]", "").toUpperCase();
    }

    public static String validaTarga(String targa) {
        return valida(targa, TARGA, "targa",
                "La targa non è valida. Formato richiesto: 2 lettere, 3 cifre, 2 lettere (es. AB123CD), senza le lettere I, O, Q, U.");
    }

    public static String validaNumeroPatente(String numero) {
        return valida(numero, PATENTE, "numero patente",
                "Il numero patente non è valido. Formati ammessi: 2 lettere, 7 cifre, 1 lettera (es. MI1234567A) oppure U, 1 cifra, 7 caratteri alfanumerici, 1 lettera (es. U1A234567B).");
    }

    private static String valida(String valore, Pattern pattern, String campo, String messaggio) {
        String n = normalizza(valore);
        if (n == null || n.isEmpty()) {
            throw new AwesomeException(CodiciErrore.ERRGEN, CodiciErrore.CAMPO_OBBLIGATORIO + ": " + campo);
        }
        if (!pattern.matcher(n).matches()) {
            throw new AwesomeException(CodiciErrore.ERRGEN, messaggio);
        }
        return n;
    }
}
