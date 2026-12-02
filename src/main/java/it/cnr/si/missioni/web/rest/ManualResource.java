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
import it.cnr.si.missioni.cmis.CMISFileAttachmentComplete;
import it.cnr.si.missioni.cmis.MimeTypes;
import it.cnr.si.missioni.service.ManualService;
import it.cnr.si.missioni.service.security.AuthoritiesConstants;
import it.cnr.si.missioni.util.Costanti;
import it.cnr.si.missioni.util.JSONResponseEntity;
import it.cnr.si.missioni.util.Utility;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.annotation.Secured;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import jakarta.annotation.security.RolesAllowed;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;

/**
 * REST controller for managing config.
 */
@Secured({AuthoritiesConstants.USER})
@RestController
@RequestMapping("/api")
public class ManualResource {

    private final Logger log = LoggerFactory.getLogger(ManualResource.class);

    @Autowired
    private ManualService manualService;

    @RequestMapping(value = "/rest/manual",
            method = RequestMethod.GET,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> getManuals(HttpServletRequest request) {
        log.debug("REST request per visualizzare gli allegati dei dettagli del Rimborso della Missione");
        try {
            List<CMISFileAttachmentComplete> lista = manualService.getManuals();
            return JSONResponseEntity.ok(lista);
        } catch (AwesomeException e) {
            log.error("getManuals", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
    }

    @Secured({Costanti.ROLE_ADMIN})
    @RequestMapping(value = "/rest/public/manual/upload",
            method = RequestMethod.POST,
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Timed
    public ResponseEntity<?> uploadManual(@RequestParam("file") MultipartFile file) {
        log.debug("REST request per caricare un manuale");
        try {
            if (file == null || file.isEmpty() || file.getContentType() == null)
                return JSONResponseEntity.badRequest("File vuoto o con tipo non specificato.");
            MimeTypes mimeTypes = Utility.getMimeType(file.getContentType());
            if (mimeTypes == null)
                return new ResponseEntity<String>("Il tipo di file selezionato: " + file.getContentType() + " non è valido.", HttpStatus.BAD_REQUEST);
            manualService.uploadManual(file.getInputStream(), file.getOriginalFilename(), mimeTypes);
            return JSONResponseEntity.ok(manualService.getManuals());
        } catch (Exception e) {
            log.error("uploadManual", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
    }

    @Secured({Costanti.ROLE_ADMIN})
    @RequestMapping(value = "/rest/manual",
            method = RequestMethod.DELETE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> deleteManual(@RequestParam("id") String id) {
        try {
            manualService.deleteManual(id);
            return JSONResponseEntity.ok(manualService.getManuals());
        } catch (Exception e) {
            log.error("deleteManual", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
    }
}
