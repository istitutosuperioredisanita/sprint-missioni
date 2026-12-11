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
import it.cnr.si.missioni.cmis.CMISFileAttachment;
import it.cnr.si.missioni.cmis.MimeTypes;
import it.cnr.si.missioni.domain.custom.persistence.OrdineMissioneAnticipo;
import it.cnr.si.missioni.service.OrdineMissioneAnticipoService;
import it.cnr.si.missioni.service.security.AuthoritiesConstants;
import it.cnr.si.missioni.service.security.SecurityService;
import it.cnr.si.missioni.util.JSONResponseEntity;
import it.cnr.si.missioni.util.Utility;
import org.apache.commons.io.IOUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.annotation.Secured;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import jakarta.annotation.security.RolesAllowed;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.List;
import java.util.Map;

/**
 * REST controller for managing the current user's account.
 */
@RestController
@Secured({AuthoritiesConstants.USER})
@RequestMapping("/api")
public class OrdineMissioneAnticipoResource {

    private final Logger log = LoggerFactory.getLogger(OrdineMissioneAnticipoResource.class);


    @Autowired
    private SecurityService securityService;

    @Autowired
    private OrdineMissioneAnticipoService ordineMissioneAnticipoService;

    /**
     * GET  /rest/ordineMissione -> get Ordine di missione byId
     */
    @RequestMapping(value = "/rest/ordineMissione/anticipo/get",
            method = RequestMethod.GET,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> getAnticipo(HttpServletRequest request,
                                         @RequestParam(value = "idMissione") Long idMissione) {
        log.debug("REST request per visualizzare i dati dell'auto propria dell'Ordine di Missione");
        try {
            OrdineMissioneAnticipo ordineMissioneAnticipo = ordineMissioneAnticipoService.getAnticipo(idMissione, true);
            return JSONResponseEntity.ok(ordineMissioneAnticipo);
        } catch (AwesomeException e) {
            log.error("ERRORE getAnticipo", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
    }

    @RequestMapping(value = "/rest/ordineMissione/anticipo/create",
            method = RequestMethod.POST,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> createAnticipoOrdineMissione(@RequestBody OrdineMissioneAnticipo ordineMissioneAnticipo, HttpServletRequest request,
                                                          HttpServletResponse response) {
        if (ordineMissioneAnticipo.getId() == null) {
            try {
                ordineMissioneAnticipo = ordineMissioneAnticipoService.createAnticipo(ordineMissioneAnticipo);
            } catch (Exception e) {
                log.error("ERRORE createAnticipoOrdineMissione", e);
                return JSONResponseEntity.badRequest(Utility.getMessageException(e));
            }
            return JSONResponseEntity.ok(ordineMissioneAnticipo);
        } else {
            String error = "Id anticipo già valorizzato";
            log.error("ERRORE createAnticipoOrdineMissione", error);
            return JSONResponseEntity.badRequest(error);
        }
    }

    @RequestMapping(value = "/rest/ordineMissione/anticipo/modify",
            method = RequestMethod.PUT,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> modifyAnticipoOrdineMissione(@RequestBody OrdineMissioneAnticipo ordineMissioneAnticipo, HttpServletRequest request,
                                                          HttpServletResponse response) {
        if (ordineMissioneAnticipo.getId() != null) {
            try {
                ordineMissioneAnticipo = ordineMissioneAnticipoService.updateAnticipo(ordineMissioneAnticipo);
            } catch (Exception e) {
                log.error("ERRORE modifyAnticipoOrdineMissione", e);
                return JSONResponseEntity.badRequest(Utility.getMessageException(e));
            }
            return JSONResponseEntity.ok(ordineMissioneAnticipo);
        } else {
            String error = "ID Anticipo dell'Ordine di missione non trovato";
            log.error("ERRORE modifyAnticipoOrdineMissione", error);
            return JSONResponseEntity.badRequest(error);
        }
    }


    /**
     * PUT /rest/ordineMissione/anticipo/mandato -> salva i dati del mandato (bozza o definitivo)
     */
    @RequestMapping(value = "/rest/ordineMissione/anticipo/mandato",
            method = RequestMethod.PUT,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> salvaMandatoAnticipo(@RequestBody OrdineMissioneAnticipo ordineMissioneAnticipo,
                                                  @RequestParam(value = "definitivo", defaultValue = "true") Boolean definitivo,
                                                  HttpServletRequest request, HttpServletResponse response) {
        try {
            ordineMissioneAnticipo = ordineMissioneAnticipoService.salvaMandato(ordineMissioneAnticipo, definitivo);
        } catch (Exception e) {
            log.error("ERRORE salvaMandatoAnticipo", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
        return JSONResponseEntity.ok(ordineMissioneAnticipo);
    }

    @RequestMapping(value = "/rest/ordineMissione/anticipo/{ids}",
            method = RequestMethod.DELETE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> deleteAnticipo(@PathVariable Long ids, HttpServletRequest request) {
        try {
            ordineMissioneAnticipoService.deleteAnticipo(ids);
            return JSONResponseEntity.ok();
        } catch (AwesomeException e) {
            log.error("ERRORE deleteAnticipo", e);
            return JSONResponseEntity.getResponse(HttpStatus.BAD_REQUEST, Utility.getMessageException(e));
        } catch (Exception e) {
            log.error("ERRORE deleteAnticipo", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
    }

    @RequestMapping(value = "/rest/public/printOrdineMissioneAnticipo",
            method = RequestMethod.GET)
    @Timed
    public @ResponseBody void printOrdineMissioneAnticipo(HttpServletRequest request,
                                                          @RequestParam(value = "idMissione") String idMissione,
                                                          HttpServletResponse res) {
        log.debug("REST request per la stampa dell'Ordine di Missione ");

        if (!StringUtils.isEmpty(idMissione)) {
            try {
                Long idMissioneLong = Long.valueOf(idMissione);
                String user = securityService.getCurrentUserLogin();
                if (user != null && idMissioneLong != null) {
                    Map<String, byte[]> map = ordineMissioneAnticipoService.printOrdineMissioneAnticipo(idMissioneLong);
                    if (map != null) {
                        res.setContentType("application/pdf");
                        String headerValue = "attachment";

                        for (String key : map.keySet()) {
                            headerValue += "; filename=\"" + key + "\"";
                            res.setHeader("Content-Disposition", headerValue);

                            try (OutputStream outputStream = res.getOutputStream();
                                 InputStream inputStream = new ByteArrayInputStream(map.get(key))) {
                                IOUtils.copy(inputStream, outputStream);
                                outputStream.flush();
                            }
                        }
                    }
                }
            } catch (Exception e) {
                log.error("ERRORE printOrdineMissioneAnticipo", e);
                throw new AwesomeException(Utility.getMessageException(e));
            }
        }
    }

    @RequestMapping(value = "/rest/ordineMissione/anticipo/print/json",
            method = RequestMethod.GET,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> jsonForPrintOrdineMissioneAnticipo(HttpServletRequest request,
                                                                @RequestParam(value = "idMissione") Long idMissione) {
        log.debug("REST request per il json della stampa dell'anticipo dell'Ordine di Missione ");
        try {
            String json = ordineMissioneAnticipoService.jsonForPrintOrdineMissione(idMissione);
            return JSONResponseEntity.ok(json);
        } catch (AwesomeException e) {
            log.error("ERRORE jsonForPrintOrdineMissioneAnticipo", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
    }

    @RequestMapping(value = "/rest/ordineMissione/anticipo",
            method = RequestMethod.PUT,
            params = {"confirm"},
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> confirmOrdineMissioneAnticipo(@RequestBody OrdineMissioneAnticipo ordineMissioneAnticipo, @RequestParam(value = "confirm") Boolean confirm,
                                                           HttpServletRequest request, HttpServletResponse response) {
        if (ordineMissioneAnticipo.getId() != null) {
            try {
                ordineMissioneAnticipo = ordineMissioneAnticipoService.updateAnticipo(ordineMissioneAnticipo, confirm);
            } catch (AwesomeException e) {
                log.error("ERRORE confirmOrdineMissioneAnticipo", e);
                return JSONResponseEntity.getResponse(HttpStatus.BAD_REQUEST, Utility.getMessageException(e));
            } catch (Exception e) {
                log.error("ERRORE confirmOrdineMissioneAnticipo", e);
                return JSONResponseEntity.badRequest(Utility.getMessageException(e));
            }
            return JSONResponseEntity.ok(ordineMissioneAnticipo);
        } else {
            String error = "ID Anticipo non trovato";
            log.error("ERRORE confirmOrdineMissioneAnticipo", error);
            return JSONResponseEntity.badRequest(error);
        }
    }

    @RequestMapping(value = "/rest/ordineMissione/anticipo/viewAttachments/{idAnticipo}",
            method = RequestMethod.GET,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Timed
    public ResponseEntity<?> getAttachments(HttpServletRequest request,
                                            @PathVariable Long idAnticipo) {
        log.debug("REST request per visualizzare gli allegati dell'anticipo");
        try {
            List<CMISFileAttachment> lista = ordineMissioneAnticipoService.getAttachments(idAnticipo);
            return JSONResponseEntity.ok(lista);
        } catch (AwesomeException e) {
            log.error("getAttachments", e);
            return JSONResponseEntity.badRequest(Utility.getMessageException(e));
        }
    }

    @RequestMapping(value = "/rest/public/ordineMissione/anticipo/uploadAllegati",
            method = RequestMethod.POST,
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Timed
    public ResponseEntity<?> uploadAllegatiAnticipo(@RequestParam(value = "idAnticipo") String idAnticipo, @RequestParam(value = "token", required = false) String token, HttpServletRequest req, @RequestParam("file") MultipartFile file) {
        log.debug("REST request per l'upload di allegati dell'anticipo");
        if (idAnticipo != null) {
            Long idAnticipoLong = Long.valueOf(idAnticipo);
            try {
                if (file != null && file.getContentType() != null) {
                    MimeTypes mimeTypes = Utility.getMimeType(file.getContentType());
                    if (mimeTypes == null) {
                        return new ResponseEntity<String>("Il tipo di file selezionato: " + file.getContentType() + " non è valido.", HttpStatus.BAD_REQUEST);
                    } else {
                        CMISFileAttachment cmisFileAttachment = ordineMissioneAnticipoService.uploadAllegato(idAnticipoLong, file.getInputStream(), file.getOriginalFilename(), mimeTypes);
                        if (cmisFileAttachment != null) {
                            return JSONResponseEntity.ok(cmisFileAttachment);
                        } else {
                            String error = "Non è stato possibile salvare il file.";
                            log.error("uploadAllegatiAnticipo", error);
                            return JSONResponseEntity.badRequest(error);
                        }
                    }
                } else {
                    String error = "File vuoto o con tipo non specificato.";
                    log.error("uploadAllegatiAnticipo", error);
                    return JSONResponseEntity.badRequest(error);
                }
            } catch (Exception e1) {
                log.error("uploadAllegatiAnticipo", e1);
                return JSONResponseEntity.badRequest(Utility.getMessageException(e1));
            }
        } else {
            String error = "Id Dettaglio non valorizzato.";
            log.error("uploadAllegatiAnticipo", error);
            return JSONResponseEntity.badRequest(error);
        }
    }
}
