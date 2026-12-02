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

package it.cnr.si.missioni.repository;

import it.cnr.si.missioni.domain.custom.persistence.AutoPropria;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

/**
 * Spring Data JPA repository for the AutoPropria entity.
 */
public interface AutoPropriaRepository extends JpaRepository<AutoPropria, Long> {

    @Query("select a from AutoPropria a where a.uid = ?1")
    List<AutoPropria> getAutoProprie(String user);

    @Query("select a from AutoPropria a where a.uid = ?1 and a.targa = ?2")
    AutoPropria getAutoPropria(String user, String targa);

    // auto gia' registrate con la stessa targa (da qualsiasi dipendente), la piu' recente per prima
    @Query("select a from AutoPropria a where upper(a.targa) = upper(?1) order by a.id desc")
    List<AutoPropria> getAutoProprieByTarga(String targa);

    @Query("select count(a) from AutoPropria a where lower(a.uid) = lower(?1)")
    long countAutoProprieByUser(String user);

//    @Query("select u from User u where u.activated = false and u.createdDate > ?1")
//    List<User> findNotActivatedUsersByCreationDateBefore(DateTime dateTime);
//
//    User findOneByEmail(String email);
}
