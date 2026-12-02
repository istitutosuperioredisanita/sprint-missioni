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

package it.cnr.si.missioni.service;


import it.cnr.si.missioni.awesome.exception.AwesomeException;
import it.cnr.si.missioni.domain.custom.persistence.DatiPatente;
import it.cnr.si.missioni.repository.AutoPropriaRepository;
import it.cnr.si.missioni.repository.DatiPatenteRepository;
import it.cnr.si.missioni.service.security.SecurityService;
import it.cnr.si.missioni.util.CodiciErrore;
import it.cnr.si.missioni.util.FormatiDocumenti;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * Service class for managing users.
 */
@Service
public class DatiPatenteService {

    private final Logger log = LoggerFactory.getLogger(DatiPatenteService.class);

    @Autowired
    private DatiPatenteRepository datiPatenteRepository;


    @Autowired
    private AutoPropriaRepository autoPropriaRepository;

    @Autowired
    private SecurityService securityService;

    @Transactional(readOnly = true)
    public DatiPatente getDatiPatente(String user) {
        return datiPatenteRepository.getDatiPatente(user);
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public DatiPatente createDatiPatente(DatiPatente datiPatente) {
        // la patente è del dipendente indicato, non di chi salva
        if (!StringUtils.hasText(datiPatente.getUid())) {
            datiPatente.setUid(securityService.getCurrentUserLogin());
        }
        datiPatente.setUid(datiPatente.getUid().trim().toLowerCase());
        datiPatente.setToBeCreated();
        validaCRUD(datiPatente);
        datiPatente = datiPatenteRepository.saveAndFlush(datiPatente);
        log.debug("Created Information for Dati Patente: {}", datiPatente);

        return datiPatente;
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public DatiPatente updateDatiPatente(DatiPatente datiPatente) {

        DatiPatente datiPatenteDB = datiPatenteRepository
                .findById((Long) datiPatente.getId())
                .orElseThrow(() -> new AwesomeException(
                        CodiciErrore.ERRGEN,
                        "Dati patente da aggiornare inesistente."
                ));

        datiPatenteDB.setNumero(datiPatente.getNumero());
        datiPatenteDB.setDataRilascio(datiPatente.getDataRilascio());
        datiPatenteDB.setDataScadenza(datiPatente.getDataScadenza());
        datiPatenteDB.setEnte(datiPatente.getEnte());
        datiPatenteDB.setToBeUpdated();

        validaCRUD(datiPatenteDB);

        datiPatenteDB = datiPatenteRepository.saveAndFlush(datiPatenteDB);

        log.debug("Updated Information for Dati Patente: {}", datiPatenteDB);
        return datiPatenteDB;
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public void deleteDatiPatente(Long idDatiPatente) {
        DatiPatente datiPatente = datiPatenteRepository.findById(idDatiPatente).orElse(null);
        if (datiPatente == null) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Dati patente da eliminare inesistenti.");
        }
        // senza patente non possono esserci auto proprie: prima vanno eliminate le auto
        if (autoPropriaRepository.countAutoProprieByUser(datiPatente.getUid()) > 0) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Non è possibile eliminare i dati della patente: sono presenti auto proprie registrate. Eliminare prima le auto.");
        }
        datiPatente.setToBeDeleted();
        datiPatenteRepository.delete(datiPatente);
        log.debug("Deleted Dati Patente: {}", idDatiPatente);
    }

    private void validaCRUD(DatiPatente datiPatente) {

        datiPatente.setNumero(FormatiDocumenti.validaNumeroPatente(datiPatente.getNumero()));

        if (!StringUtils.hasText(datiPatente.getEnte())) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "L'ente di rilascio della patente è obbligatorio.");
        }
        datiPatente.setEnte(datiPatente.getEnte().trim());
        if (datiPatente.getDataRilascio() == null || datiPatente.getDataScadenza() == null) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Data rilascio e data scadenza della patente sono obbligatorie.");
        }
        datiPatente.setDataRilascio(datiPatente.getDataRilascio().toLocalDate().atStartOfDay());
        datiPatente.setDataScadenza(datiPatente.getDataScadenza().toLocalDate().atStartOfDay());
        // oggi prima della data rilascio = errore
        if (LocalDateTime.now().isBefore(datiPatente.getDataRilascio())) {
            throw new AwesomeException(
                    CodiciErrore.ERRGEN,
                    "La data di rilascio della patente non può essere successiva alla data odierna."
            );
        }
        // scadenza prima di rilascio = errore
        if (datiPatente.getDataScadenza().isBefore(datiPatente.getDataRilascio())) {
            throw new AwesomeException(
                    CodiciErrore.ERRGEN,
                    "La data di rilascio della patente non può essere successiva alla data di scadenza."
            );
        }
    }
}
