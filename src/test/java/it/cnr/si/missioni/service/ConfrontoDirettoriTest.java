package it.cnr.si.missioni.service;

import static org.junit.jupiter.api.Assertions.*;

import it.cnr.si.missioni.service.ConfrontoDirettori.Esito;
import it.cnr.si.missioni.service.ConfrontoDirettori.Tipo;
import it.cnr.si.missioni.util.data.Uo;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ConfrontoDirettoriTest {

    private static Uo uo(String codice, String direttore) {
        Uo u = new Uo();
        u.setCodiceUo(codice);
        u.setUidDirettore(direttore);
        return u;
    }

    private static Esito di(List<Esito> esiti, String codice) {
        return esiti.stream().filter(e -> e.codiceUo().equals(codice)).findFirst().orElseThrow();
    }

    @Test
    void classificaOgniUo() {
        List<Uo> tabella = List.of(
            uo("000001", "luca.lucentini@iss.it"),   // uguale, ma ACE lo scrive diverso nelle maiuscole
            uo("000002", "marco.martuzzi@iss.it"),   // cambiato
            uo("000003", null),                      // non c'era e ora c'e'
            uo("000004", "paola.rossi@iss.it"),      // ACE non ne restituisce
            uo("000005", "anna.verdi@iss.it"),       // ACE restituisce vuoto
            uo("000006", "carlo.neri@iss.it"));      // errore nella lettura
        Map<String, String> ace = Map.of(
            "000001", "  Luca.Lucentini@iss.it ",
            "000002", "marco.silano@iss.it",
            "000003", "daniela.merlo@iss.it",
            "000005", "   ");

        List<Esito> esiti = ConfrontoDirettori.confronta(tabella, codice -> {
            if (codice.equals("000006")) {
                throw new IllegalStateException("ACE non risponde");
            }
            return ace.get(codice); // null per 000004
        });

        assertEquals(Tipo.INVARIATO, di(esiti, "000001").tipo());
        assertEquals(Tipo.AGGIORNATO, di(esiti, "000002").tipo());
        assertEquals("marco.martuzzi@iss.it", di(esiti, "000002").prima());
        assertEquals("marco.silano@iss.it", di(esiti, "000002").dopo());
        assertEquals(Tipo.AGGIUNTO, di(esiti, "000003").tipo());
        assertNull(di(esiti, "000003").prima());
        assertEquals(Tipo.SENZA_RISPOSTA, di(esiti, "000004").tipo());
        assertEquals(Tipo.SENZA_RISPOSTA, di(esiti, "000005").tipo());
        assertEquals(Tipo.ERRORE, di(esiti, "000006").tipo());
        assertTrue(di(esiti, "000006").errore().contains("ACE non risponde"));
        assertEquals(6, esiti.size(), "un errore non ferma le altre UO");
    }

    @Test
    void scriveSoloQuelloCheCambiaENonSvuotaMai() {
        List<Uo> tabella = List.of(uo("000001", "a@iss.it"), uo("000002", "b@iss.it"), uo("000003", null), uo("000004", "d@iss.it"));
        Map<String, String> ace = Map.of("000001", "a@iss.it", "000002", "nuovo@iss.it", "000003", "c@iss.it");
        List<Esito> esiti = ConfrontoDirettori.confronta(tabella, ace::get);

        Map<String, String> daScrivere = ConfrontoDirettori.daScrivere(esiti);
        assertEquals(Map.of("000002", "nuovo@iss.it", "000003", "c@iss.it"), daScrivere);
        assertFalse(daScrivere.containsKey("000004"), "ACE non risponde: resta il direttore di prima");
        assertEquals(1, ConfrontoDirettori.conta(esiti, Tipo.INVARIATO));
        assertEquals(1, ConfrontoDirettori.conta(esiti, Tipo.AGGIORNATO));
        assertEquals(1, ConfrontoDirettori.conta(esiti, Tipo.AGGIUNTO));
        assertEquals(1, ConfrontoDirettori.conta(esiti, Tipo.SENZA_RISPOSTA));
    }

    @Test
    void conAceIrraggiungibileNonSiToccaNiente() {
        List<Uo> tabella = List.of(uo("000001", "a@iss.it"), uo("000002", "b@iss.it"));
        List<Esito> esiti = ConfrontoDirettori.confronta(tabella, codice -> {
            throw new RuntimeException("timeout");
        });
        assertTrue(ConfrontoDirettori.tuttiInErrore(esiti));
        assertTrue(ConfrontoDirettori.daScrivere(esiti).isEmpty());

        // basta una UO letta per non considerarlo un guasto generale
        List<Esito> misto = ConfrontoDirettori.confronta(tabella, codice -> {
            if (codice.equals("000001")) throw new RuntimeException("timeout");
            return "x@iss.it";
        });
        assertFalse(ConfrontoDirettori.tuttiInErrore(misto));
        assertFalse(ConfrontoDirettori.tuttiInErrore(new ArrayList<>()), "senza UO non c'e' nessun guasto");
    }

    @Test
    void ilLettoreRiceveIlCodiceCosiCom_eInTabella() {
        List<String> chiesti = new ArrayList<>();
        ConfrontoDirettori.confronta(List.of(uo("000009", null), uo("001000", null)), codice -> {
            chiesti.add(codice);
            return null;
        });
        assertEquals(List.of("000009", "001000"), chiesti);
    }
}
