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
import it.cnr.si.missioni.cmis.AbstractCMISOrdineMissioneService;
import it.cnr.si.missioni.cmis.CMISFileAttachmentComplete;
import it.cnr.si.missioni.cmis.MimeTypes;
import it.cnr.si.missioni.cmis.MissioniCMISService;
import it.cnr.si.missioni.cmis.StoragePath;
import it.cnr.si.missioni.domain.custom.persistence.OrdineMissione;
import it.cnr.si.missioni.service.security.SecurityService;
import it.cnr.si.missioni.util.CodiciErrore;
import it.cnr.si.missioni.util.Utility;
import it.cnr.si.spring.storage.StorageObject;
import it.cnr.si.spring.storage.config.StoragePropertyNames;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.GregorianCalendar;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class ManualService {

    @Autowired
    private MissioniCMISService missioniCMISService;

    @Autowired
    private SecurityService securityService;

    public List<CMISFileAttachmentComplete> getManuals() throws AwesomeException {
        StorageObject folder = missioniCMISService.getStorageObjectByPath(missioniCMISService.getBasePath().getPathManual());
        if (folder != null) {
            List<StorageObject> children = missioniCMISService.getChildren(folder);
            if (children != null) {
                List<CMISFileAttachmentComplete> lista = new ArrayList<CMISFileAttachmentComplete>();
                for (StorageObject doc : children) {
                    CMISFileAttachmentComplete cmisFileAttachment = new CMISFileAttachmentComplete();
                    cmisFileAttachment.setNomeFile(doc.getPropertyValue(StoragePropertyNames.DESCRIPTION.value()));
                    String version = doc.getPropertyValue(MissioniCMISService.PROPERTY_VERSIONE_MANUALE);
                    if (version == null) {
                        version = doc.getPropertyValue(MissioniCMISService.PROPERTY_VERSION_LABEL);
                    }
                    cmisFileAttachment.setVersion(version == null ? "1" : version);
                    GregorianCalendar cal = doc.getPropertyValue(MissioniCMISService.PROPERTY_LAST_MODIFICATION_DATE);
                    cmisFileAttachment.setDate(cal == null ? null : cal.getTime());
                    cmisFileAttachment.setId(doc.getKey());
                    lista.add(cmisFileAttachment);
                }
                return lista;
            }
        }
        return Collections.emptyList();
    }

    public void deleteManual(String id) throws AwesomeException {
        if (getManuals().stream().noneMatch(manual -> id.equals(manual.getId()))) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Manuale non trovato.");
        }
        missioniCMISService.deleteNode(id);
    }

    public void uploadManual(InputStream inputStream, String name, MimeTypes mimeTypes) throws AwesomeException {
        String path = missioniCMISService.getBasePath().getPathManual();
        try {
            if (missioniCMISService.getStorageObjectByPath(path) == null) {
                String nomeCartella = path.substring(path.lastIndexOf('/') + 1);
                Map<String, Object> cartella = new HashMap<String, Object>();
                cartella.put(StoragePropertyNames.OBJECT_TYPE_ID.value(), MissioniCMISService.PROPERTY_FOLDER);
                cartella.put(MissioniCMISService.PROPERTY_NAME, nomeCartella);
                missioniCMISService.createFolderIfNotPresent(path.substring(0, path.lastIndexOf('/')), nomeCartella, cartella);
            }
        } catch (Exception e) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Impossibile creare la cartella dei manuali sul Documentale (" + Utility.getMessageException(e) + ")");
        }
        String fileName = missioniCMISService.sanitizeFilename(name);
        Map<String, Object> metadataProperties = new HashMap<String, Object>();
        // se esiste già un manuale con lo stesso nome il caricamento lo sostituisce e la versione aumenta di uno
        metadataProperties.put(MissioniCMISService.PROPERTY_VERSIONE_MANUALE, String.valueOf(prossimaVersione(path, fileName)));
        metadataProperties.put(StoragePropertyNames.OBJECT_TYPE_ID.value(), OrdineMissione.CMIS_PROPERTY_ATTACHMENT_DOCUMENT);
        metadataProperties.put(MissioniCMISService.PROPERTY_DESCRIPTION, fileName);
        metadataProperties.put(MissioniCMISService.PROPERTY_TITLE, fileName);
        metadataProperties.put(MissioniCMISService.PROPERTY_NAME, fileName);
        metadataProperties.put(MissioniCMISService.PROPERTY_AUTHOR, securityService.getCurrentUserLogin());
        metadataProperties.put(AbstractCMISOrdineMissioneService.PROPERTY_TIPOLOGIA_DOC, OrdineMissione.CMIS_PROPERTY_NAME_DOC_ALLEGATO);
        metadataProperties.put(AbstractCMISOrdineMissioneService.PROPERTY_TIPOLOGIA_DOC_SPECIFICA, OrdineMissione.CMIS_PROPERTY_NAME_TIPODOC_ALLEGATO);
        metadataProperties.put(AbstractCMISOrdineMissioneService.PROPERTY_TIPOLOGIA_DOC_MISSIONI, OrdineMissione.CMIS_PROPERTY_NAME_TIPODOC_ALLEGATO);
        try {
            missioniCMISService.restoreSimpleDocument(metadataProperties, inputStream, mimeTypes.mimetype(), fileName, StoragePath.construct(path));
        } catch (Exception e) {
            throw new AwesomeException(CodiciErrore.ERRGEN, "Errore nel salvataggio del manuale sul Documentale (" + Utility.getMessageException(e) + ")");
        }
    }

    private int prossimaVersione(String path, String fileName) {
        StorageObject esistente = missioniCMISService.getStorageObjectByPath(path + "/" + fileName);
        if (esistente == null) {
            return 1;
        }
        String corrente = esistente.getPropertyValue(MissioniCMISService.PROPERTY_VERSIONE_MANUALE);
        try {
            return corrente == null ? 2 : Integer.parseInt(corrente.trim()) + 1;
        } catch (NumberFormatException e) {
            return 2;
        }
    }
}
