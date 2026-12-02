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

package it.cnr.si.missioni.web.rest;


import com.codahale.metrics.annotation.Timed;
import it.cnr.si.missioni.domain.custom.persistence.DatiPatente;
import it.cnr.si.missioni.service.DatiPatenteService;
import it.cnr.si.missioni.service.security.AuthoritiesConstants;
import it.cnr.si.missioni.util.JSONResponseEntity;
import it.cnr.si.missioni.util.Utility;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.annotation.Secured;
import org.springframework.web.bind.annotation.*;

import jakarta.annotation.security.RolesAllowed;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * REST controller for managing the current user's account.
 */
@RestController
@Secured({AuthoritiesConstants.USER})
@RequestMapping("/api")
public class DatiPatenteResource {

    private final Logger log = LoggerFactory.getLogger(DatiPatenteResource.class);

    @Autowired
    private DatiPatenteService datiPatenteService;

    /**
     * GET  /rest/account -> get the current user.
     */
    @RequestMapping(value = "/rest/datiPatente",
            method = RequestMethod.GET,
            params = {"user"},
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> getDatiPatente(@RequestParam(value = "user") String user) {
        log.debug("REST request per visualizzare i dati della Patente");
        DatiPatente datiPatente = datiPatenteService.getDatiPatente(user);
        return JSONResponseEntity.ok(datiPatente);
    }

    @RequestMapping(value = "/rest/datiPatente",
            method = RequestMethod.POST,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> registerDatiPatente(@RequestBody DatiPatente datiPatente, HttpServletRequest request,
                                                 HttpServletResponse response) {
        try {
            if (datiPatente.getId() == null) {
                datiPatenteService.createDatiPatente(datiPatente);
            } else {
                datiPatenteService.updateDatiPatente(datiPatente);
            }
            return JSONResponseEntity.ok();
        } catch (DataIntegrityViolationException e) {
            log.error("registerDatiPatente", e);
            String causa = String.valueOf(e.getMostSpecificCause().getMessage()).toUpperCase();
            if (causa.contains("UK_DATI_PATENTE_NUMERO")) {
                return JSONResponseEntity.badRequest("Il numero patente risulta già assegnato a un altro dipendente.");
            } else if (causa.contains("UK_DATI_PATENTE_USER")) {
                return JSONResponseEntity.badRequest("Per il dipendente è già presente una patente: può averne una sola.");
            }
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        } catch (Exception e) {
            log.error("registerDatiPatente", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
    }

    @RequestMapping(value = "/rest/datiPatente/{id}",
            method = RequestMethod.DELETE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> deleteDatiPatente(@PathVariable Long id) {
        try {
            datiPatenteService.deleteDatiPatente(id);
            return JSONResponseEntity.ok();
        } catch (Exception e) {
            log.error("deleteDatiPatente", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
    }
}
