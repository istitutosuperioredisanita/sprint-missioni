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
import it.cnr.si.missioni.awesome.exception.AwesomeException;
import it.cnr.si.missioni.domain.custom.persistence.AutoPropria;
import it.cnr.si.missioni.service.AutoPropriaService;
import it.cnr.si.missioni.service.security.AuthoritiesConstants;
import it.cnr.si.missioni.util.CodiciErrore;
import it.cnr.si.missioni.util.FormatiDocumenti;
import it.cnr.si.missioni.util.JSONResponseEntity;
import it.cnr.si.missioni.util.Utility;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.annotation.Secured;
import org.springframework.web.bind.annotation.*;

import jakarta.annotation.security.RolesAllowed;
import jakarta.persistence.OptimisticLockException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;

/**
 * REST controller for managing the current user's account.
 */
@RestController
@Secured({AuthoritiesConstants.USER})
@RequestMapping("/api")
public class AutoPropriaResource {

    private final Logger log = LoggerFactory.getLogger(AutoPropriaResource.class);


    @Autowired
    private AutoPropriaService autoPropriaService;

    /**
     * GET  /rest/account -> get the current user.
     */
    @RequestMapping(value = "/rest/autoPropria",
            method = RequestMethod.GET,
            params = {"user"},
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> getAutoProprie(@RequestParam(value = "user") String user) {
        log.debug("REST request per visualizzare i dati di Auto Propria");
        List<AutoPropria> autoProprie = autoPropriaService.getAutoProprie(user);
        return JSONResponseEntity.ok(autoProprie);
    }

    /**
     * GET  /rest/autoPropria/targa/{targa} -> marca, modello e polizza di un'auto gia' registrata con la targa indicata
     * (anche da un altro dipendente): servono solo a precompilare i campi, non si espongono altri dati.
     */
    @RequestMapping(value = "/rest/autoPropria/targa/{targa}",
            method = RequestMethod.GET,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> getDatiAutoByTarga(@PathVariable String targa) {
        AutoPropria auto = autoPropriaService.getDatiAutoByTarga(targa);
        java.util.Map<String, String> dati = new java.util.HashMap<>();
        if (auto != null) {
            dati.put("marca", auto.getMarca());
            dati.put("modello", auto.getModello());
            dati.put("polizzaAssicurativa", auto.getPolizzaAssicurativa());
        }
        return JSONResponseEntity.ok(dati);
    }

    @RequestMapping(value = "/rest/autoPropria",
            method = RequestMethod.POST,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> createAutoPropria(@RequestBody AutoPropria autoPropria, HttpServletRequest request,
                                               HttpServletResponse response) {
        autoPropria.setTarga(FormatiDocumenti.normalizza(autoPropria.getTarga()));
        if (autoPropria.getId() == null) {
            AutoPropria auto = autoPropriaService.getAutoPropria(autoPropria.getUid(), autoPropria.getTarga());
            if (auto != null) {
                log.error("ERRORE createAutoPropria ", CodiciErrore.TARGA_GIA_INSERITA);
                return JSONResponseEntity.badRequest("La targa indicata risulta già inserita per questo dipendente.");
            }
            try {
                autoPropria = autoPropriaService.createAutoPropria(autoPropria.getUid(), autoPropria);
            } catch (AwesomeException | OptimisticLockException e) {
                log.error("ERRORE createAutoPropria ", e);
                return JSONResponseEntity.badRequest(Utility.getMessageException(e));
            }
            return JSONResponseEntity.ok(autoPropria);
        } else {
            String error = "Id Auto Propria già valorizzato";
            log.error("ERRORE createAutoPropria", error);
            return JSONResponseEntity.badRequest(error);
        }
    }

    @RequestMapping(value = "/rest/autoPropria",
            method = RequestMethod.PUT,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> modifyAutoPropria(@RequestBody AutoPropria autoPropria, HttpServletRequest request,
                                               HttpServletResponse response) {
        if (autoPropria != null && autoPropria.getId() != null) {
            autoPropria.setTarga(FormatiDocumenti.normalizza(autoPropria.getTarga()));
            AutoPropria auto = autoPropriaService.getAutoPropria(autoPropria.getUid(), autoPropria.getTarga());
            if (auto != null && !autoPropria.getId().equals(auto.getId())) {
                log.error("ERRORE modifyAutoPropria ", CodiciErrore.TARGA_GIA_INSERITA);
                return JSONResponseEntity.badRequest("La targa indicata risulta già inserita per questo dipendente.");
            }
            try {
                autoPropria = autoPropriaService.updateAutoPropria(autoPropria);
            } catch (AwesomeException  | OptimisticLockException e) {
                log.error("ERRORE modifyAutoPropria", e);
                return JSONResponseEntity.badRequest(Utility.getMessageException(e));
            }
            return JSONResponseEntity.ok(autoPropria);
        } else {
            String error = "Id Auto Propria non valorizzato";
            log.error("ERRORE modifyAutoPropria", error);
            return JSONResponseEntity.badRequest(error);
        }
    }

    @RequestMapping(value = "/rest/autoPropria/{ids}",
            method = RequestMethod.DELETE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> deleteAutoPropria(@PathVariable Long ids, HttpServletRequest request) {
        try {
            autoPropriaService.deleteAutoPropria(ids);
            return JSONResponseEntity.ok();
        } catch (AwesomeException  | OptimisticLockException e) {
            log.error("ERRORE deleteAutoPropria", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
    }

}
