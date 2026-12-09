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

package it.cnr.si.missioni.util.data;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;

import jakarta.annotation.Generated;
import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

@JsonSerialize(include = JsonSerialize.Inclusion.NON_NULL)
@Generated("org.jsonschema2pojo")
@JsonPropertyOrder({
        "title",
        "utentePresidenteSpeciale"
})
public class UtentiPresidenteSpeciali implements Serializable {

    @JsonProperty("title")
    private String title;
    @JsonProperty("utentePresidenteSpeciale")
    private List<UtentePresidenteSpeciale> utentePresidenteSpeciale = new ArrayList<UtentePresidenteSpeciale>();

    /**
     * @return The title
     */
    @JsonProperty("title")
    public String getTitle() {
        return title;
    }

    /**
     * @param title The title
     */
    @JsonProperty("title")
    public void setTitle(String title) {
        this.title = title;
    }

    /**
     * @return The utentePresidenteSpeciale
     */
    @JsonProperty("utentePresidenteSpeciale")
    public List<UtentePresidenteSpeciale> getUtentePresidenteSpeciale() {
        return utentePresidenteSpeciale;
    }

    /**
     * @param utentePresidenteSpeciale The utentePresidenteSpeciale
     */
    @JsonProperty("utentePresidenteSpeciale")
    public void setUtentePresidenteSpeciale(List<UtentePresidenteSpeciale> utentePresidenteSpeciale) {
        this.utentePresidenteSpeciale = utentePresidenteSpeciale;
    }

}