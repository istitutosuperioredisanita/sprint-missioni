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

import it.cnr.si.missioni.awesome.exception.AwesomeException;
import it.cnr.si.missioni.util.CodiciErrore;
import it.cnr.si.missioni.util.Utility;
import it.cnr.si.missioni.util.data.DataUsersSpecial;
import it.cnr.si.missioni.util.data.DatiUo;
import it.cnr.si.missioni.util.data.Uo;
import it.cnr.si.missioni.util.data.UoForUsersSpecial;
import it.cnr.si.missioni.util.data.UsersSpecial;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Lettura dalle tabelle DATI_UO, UTENTE_SPECIALE e UTENTE_SPECIALE_UO dei dati che prima stavano nei file
 * datiUo.json e usersSpecialForUo.json. Restituisce gli stessi oggetti di prima (DatiUo, DataUsersSpecial),
 * cosi' il resto dell'applicazione non cambia. Il risultato si memorizza in cache (LoadFilesService) e si
 * ricarica con gli endpoint /api/rest/config/datiUo e /api/rest/config/specialUsers.
 */
@Repository
public class DatiUoRepository {
    static final String TITOLO_DATI_UO = "Dati delle UO";
    static final String TITOLO_UTENTI_SPECIALI = "Utenti speciali per UO";

    private final JdbcTemplate jdbc;

    public DatiUoRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public DatiUo leggiDatiUo() {
        try {
            List<Uo> uo = jdbc.query(
                "SELECT CODICE_UO, UID_DIRETTORE, FIRMA_SPESA, ORDINE_DA_VALIDARE FROM DATI_UO ORDER BY CODICE_UO",
                (rs, i) -> {
                    Uo u = new Uo();
                    u.setCodiceUo(rs.getString("CODICE_UO"));
                    u.setUidDirettore(rs.getString("UID_DIRETTORE"));
                    u.setFirmaSpesa(rs.getString("FIRMA_SPESA"));
                    u.setOrdineDaValidare(rs.getString("ORDINE_DA_VALIDARE"));
                    return u;
                });
            DatiUo dati = new DatiUo();
            dati.setTitle(TITOLO_DATI_UO);
            dati.setUo(uo);
            return dati;
        } catch (Exception e) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Errore in fase di lettura della tabella DATI_UO." + Utility.getMessageException(e));
        }
    }

    /**
     * Aggiorna UID_DIRETTORE nelle UO indicate (codice UO -> nuovo direttore), tutte o nessuna.
     *
     * @return il numero di righe modificate
     */
    @Transactional
    public int aggiornaDirettori(Map<String, String> direttorePerUo) {
        int modificate = 0;
        for (Map.Entry<String, String> e : direttorePerUo.entrySet()) {
            modificate += jdbc.update("UPDATE DATI_UO SET UID_DIRETTORE = ? WHERE CODICE_UO = ?", e.getValue(), e.getKey());
        }
        return modificate;
    }

    public DataUsersSpecial leggiUtentiSpeciali() {
        try {
            Map<String, UsersSpecial> perUid = new LinkedHashMap<>();
            jdbc.query("SELECT UID_UTENTE, TUTTE_LE_UO FROM UTENTE_SPECIALE ORDER BY UID_UTENTE", rs -> {
                UsersSpecial u = new UsersSpecial();
                u.setUid(rs.getString("UID_UTENTE"));
                u.setAll(rs.getString("TUTTE_LE_UO"));
                u.setUoForUsersSpecial(new ArrayList<>());
                perUid.put(u.getUid(), u);
            });
            jdbc.query("SELECT UID_UTENTE, CODICE_UO, ORDINE_DA_VALIDARE, RENDI_DEFINITIVO FROM UTENTE_SPECIALE_UO ORDER BY UID_UTENTE, CODICE_UO", rs -> {
                UsersSpecial u = perUid.get(rs.getString("UID_UTENTE"));
                if (u != null) {
                    UoForUsersSpecial r = new UoForUsersSpecial();
                    r.setCodice_uo(rs.getString("CODICE_UO"));
                    r.setOrdine_da_validare(rs.getString("ORDINE_DA_VALIDARE"));
                    r.setRendi_definitivo(rs.getString("RENDI_DEFINITIVO"));
                    u.getUoForUsersSpecials().add(r);
                }
            });
            DataUsersSpecial dati = new DataUsersSpecial();
            dati.setTitle(TITOLO_UTENTI_SPECIALI);
            dati.setUsersSpecial(new ArrayList<>(perUid.values()));
            return dati;
        } catch (Exception e) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Errore in fase di lettura delle tabelle UTENTE_SPECIALE." + Utility.getMessageException(e));
        }
    }
}
