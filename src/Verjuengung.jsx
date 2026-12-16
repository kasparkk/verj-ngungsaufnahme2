import { useState, useEffect, useRef } from "react";
import { farben, leererKreis, START_BAUMARTEN, BAUMART_VORSCHLAEGE } from "./konfiguration.js";
import TippVorschlaege from "./komponenten/TippVorschlaege.jsx";
import ArtenWahl, { gemerkteArten, merkeArten } from "./komponenten/ArtenWahl.jsx";
import {
  ladeAlles,
  speichereAlles,
  heute,
  startBaumarten,
  leeresBlatt,
  blattSchluessel,
  VERJ_ARTEN_SCHLUESSEL,
} from "./speicher.js";
import { normDatum, zeigeDatum, wochentag } from "./datum.js";
import { OEFFNEN_SCHLUESSEL } from "./Daten.jsx";
import { baueTabelle, baueZeilen } from "./tabelle.js";
import { baueXlsx } from "./werkzeuge/export.js";
import PersonWahl, {
  NamenWahl,
  personWert,
  gemerkteNamen,
  nameUebernehmen,
  personModusGemerkt,
  merkePersonModus,
} from "./komponenten/PersonWahl.jsx";
import KoordinatenKopieren from "./komponenten/KoordinatenKopieren.jsx";
import { zeilenHochladen, ergebnisAllePersonen, ergebnisEinePerson, istSchlafend } from "./datenbank.js";
import { baueGeoJsonKreise, geoDateiname } from "./ergebnisExport.js";
import ZaehlBox from "./komponenten/ZaehlBox.jsx";
import UebersichtTabelle from "./komponenten/UebersichtTabelle.jsx";
import StandortKarte from "./komponenten/StandortKarte.jsx";
import ErgebnisAnsicht from "./komponenten/ErgebnisAnsicht.jsx";
import { useT, artName } from "./sprache.js";
import { weitergeben as weitergebenDatei } from "./werkzeuge/export.js";
import { ortung } from "./werkzeuge/gps.js";

// Wartezeit nach der letzten Aenderung, bevor automatisch abgeglichen wird.
const SYNC_VERZOEGERUNG = 1500;

export default function Verjuengung() {
  const t = useT();
  // Geraeteweit - aendert sich nicht von Tag zu Tag.
  const [trupp, setTrupp] = useState("");
  const [radius, setRadius] = useState("100");

  // Der gerade offene Aufnahmetag und seine Zaehlung.
  const [datum, setDatum] = useState(heute());
  const [abteilung, setAbteilung] = useState("");
  const [arten, setArten] = useState(startBaumarten);
  const [mitVerbiss, setMitVerbiss] = useState(false);
  const [kreise, setKreise] = useState([leererKreis(1)]);
  const [aktiv, setAktiv] = useState(0);

  // Die uebrigen Aufnahmetage, nach Datum abgelegt.
  const [andereBlaetter, setAndereBlaetter] = useState({});
  /* Welche Kombinationen aus Probekreis und Baumart dieses Blatt schon
     hochgeladen hat. Nur damit laesst sich eine Korrektur nach unten
     uebermitteln - siehe beim Abgleich. */
  const [gesendet, setGesendet] = useState([]);
  /* Das Gebietsfeld ist freier Text. Wuerde jedes getippte Zeichen ein Blatt
     wechseln, entstuenden beim Eintippen von "4138 b1" acht Blaetter. Das
     Feld haelt deshalb einen Entwurf; uebernommen wird beim Verlassen. */
  const [abteilungEntwurf, setAbteilungEntwurf] = useState("");
  const [geladen, setGeladen] = useState(false);

  // Fuer den restlichen Ablauf weiterhin als ein Block.
  const kopf = { trupp, abteilung, datum, radius };

  /* Der offene Tag, auch fuer spaet eintreffende Antworten erreichbar
     (siehe holeStandort). */
  const datumRef = useRef(datum);
  datumRef.current = datum;

  const [hinweis, setHinweis] = useState("");
  const [neueArt, setNeueArt] = useState("");
  const [csvText, setCsvText] = useState(null);
  const [uebersichtOffen, setUebersichtOffen] = useState(false);
  const [standorteOffen, setStandorteOffen] = useState(false);
  const [einrichtenOffen, setEinrichtenOffen] = useState(true);
  const [personModus, setPersonModus] = useState(personModusGemerkt);
  const [artenOffen, setArtenOffen] = useState(false);
  const [mehrOffen, setMehrOffen] = useState(false);
  const [gpsLaeuft, setGpsLaeuft] = useState(false);
  const [holtBlatt, setHoltBlatt] = useState(false);
  /* Hoehe der festen unteren Leiste. Der Inhalt bekommt genau so viel
     Polster, sonst verdeckt sie das letzte Bedienelement.

     Fest eingetragene 112 px haben lange gereicht und sind beim Zweizeiler
     auf dem Geodaten-Knopf gekippt: bei 320 px wuchs die Leiste auf 116 px,
     weil dort auch der Abgleich-Hinweis umbricht. Gemessen statt geraten
     haelt auch, wenn spaeter eine Fehlermeldung eine Zeile mehr braucht. */
  const leisteRef = useRef(null);
  const [leisteHoehe, setLeisteHoehe] = useState(112);
  // Tage, an denen fuer diese Person in diesem Gebiet etwas in der
  // Datenbank steht - zum Antippen, siehe blattZurueckholen.
  const [angeboteneTage, setAngeboteneTage] = useState([]);

  // "" = noch nichts zu senden, sonst sync | ok | err | offline
  const [syncStatus, setSyncStatus] = useState("");
  const [syncGrund, setSyncGrund] = useState("");
  const [sendet, setSendet] = useState(false);

  const [ergebnis, setErgebnis] = useState(null);
  const [rohzeilen, setRohzeilen] = useState([]);
  const [personen, setPersonen] = useState([]);
  const [ergebnisLaedt, setErgebnisLaedt] = useState(false);
  const [ergebnisFehler, setErgebnisFehler] = useState(null);
  const [nurDiesePerson, setNurDiesePerson] = useState(false);

  // Aufnahmen beim Start vom Geraet laden (aelterer Stand wird mit uebernommen).
  useEffect(() => {
    const stand = ladeAlles();
    /* Aus „Daten“ geoeffnet: dann genau dieses Blatt, auch wenn es nicht
       von heute ist - und der Tag gilt als bewusst gewaehlt. */
    let ziel = null;
    try {
      ziel = JSON.parse(localStorage.getItem(OEFFNEN_SCHLUESSEL) ?? "null");
      localStorage.removeItem(OEFFNEN_SCHLUESSEL);
    } catch {
      ziel = null;
    }
    if (ziel) {
      stand.trupp = ziel.trupp ?? stand.trupp;
      stand.abteilung = ziel.abteilung ?? stand.abteilung;
    }
    /* Alte Speicherstaende koennen freien Text enthalten. "c" wird zu "C",
       alles andere faellt weg - lieber einmal neu waehlen als unbemerkt
       unter einem falschen Namen weiterzaehlen. */
    setTrupp(personWert(stand.trupp));
    // Wer schon eine Person hat, faengt beim Zaehlen an, nicht beim Einrichten.
    setEinrichtenOffen(!personWert(stand.trupp));
    setRadius(stand.radius);

    /* Der Tag faengt beim Oeffnen immer bei heute an.

       Frueher stand hier der zuletzt benutzte Tag, damit eine angefangene
       Aufnahme weiterlaeuft. Wer die App Tage spaeter wieder aufmachte und
       lostzaehlte, zaehlte damit unbemerkt in ein altes Blatt - so sind
       einmal sieben Probekreise vom 07.09. im Blatt vom 28.08. gelandet.

       Heute ist der einzige Tag, an dem man im Bestand stehen kann. Wer
       einen alten Zettel nachtraegt, stellt das Datum von Hand zurueck und
       bekommt sein Blatt samt allem, was darauf steht, wieder hervor -
       verloren geht nichts, es faengt nur nicht mehr von selbst dort an. */
    const tag = ziel?.datum || heute();
    setDatum(tag);
    if (ziel?.datum && ziel.datum !== heute()) setTagBestaetigt(ziel.datum);

    const schluessel = blattSchluessel(stand.trupp, tag, stand.abteilung);
    const { [schluessel]: offenes, ...uebrige } = stand.blaetter;
    const blatt = offenes || leeresBlatt();
    setAbteilung(stand.abteilung ?? "");
    setAbteilungEntwurf(stand.abteilung ?? "");
    setArten(blatt.arten?.length ? blatt.arten : startBaumarten());
    setKreise(blatt.kreise?.length ? blatt.kreise : [leererKreis(1)]);
    setAktiv(blatt.aktiv ?? 0);
    setGesendet(blatt.gesendet ?? []);
    setMitVerbiss(blatt.mitVerbiss !== false);
    setAndereBlaetter(uebrige);

    setGeladen(true);
  }, []);

  useEffect(() => {
    const leiste = leisteRef.current;
    if (!leiste || typeof ResizeObserver === "undefined") return;
    const messen = () => setLeisteHoehe(Math.ceil(leiste.getBoundingClientRect().height));
    messen();
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(leiste);
    return () => beobachter.disconnect();
  }, []);

  // Nach jeder Aenderung sofort lokal sichern (auch ohne Netz).
  useEffect(() => {
    if (!geladen) return;
    try {
      speichereAlles({
        trupp,
        radius,
        datum,
        abteilung,
        blaetter: {
          ...andereBlaetter,
          [blattSchluessel(trupp, datum, abteilung)]: { arten, kreise, aktiv, gesendet, mitVerbiss },
        },
      });
    } catch {
      setHinweis(t("Speichern fehlgeschlagen"));
    }
  }, [trupp, radius, datum, abteilung, arten, kreise, aktiv, gesendet, mitVerbiss, andereBlaetter, geladen]);

  /* Blatt wechseln - ausgeloest vom Datum oder vom Gebiet.

     Ein Blatt gehoert zu einem Tag IN einem Gebiet. Die bisherige Zaehlung
     wird unter ihrem Schluessel abgelegt und das Zielblatt hervorgeholt -
     oder faengt leer an. In einem neuen Gebiet auch ohne Baumarten: die
     vom letzten Gebiet wuerden sonst vorgewaehlt mitwandern. "Was zaehlst du?" bietet die
     zuletzt benutzten Arten zum Antippen an. */
  const blattWechseln = (neuesDatum, neueAbteilung, neuerTrupp) => {
    const zielDatum = neuesDatum ?? datum;
    const zielAbteilung = (neueAbteilung ?? abteilung).trim();
    const zielTrupp = neuerTrupp ?? trupp;
    const von = blattSchluessel(trupp, datum, abteilung);
    const nach = blattSchluessel(zielTrupp, zielDatum, zielAbteilung);
    if (von === nach) return;

    setAndereBlaetter((alle) => {
      const { [nach]: _weg, ...rest } = alle;
      return { ...rest, [von]: { arten, kreise, aktiv, gesendet, mitVerbiss } };
    });

    const ziel = andereBlaetter[nach];
    if (ziel) {
      setArten(ziel.arten?.length ? ziel.arten : startBaumarten());
      setKreise(ziel.kreise?.length ? ziel.kreise : [leererKreis(1)]);
      setAktiv(ziel.aktiv ?? 0);
      setGesendet(ziel.gesendet ?? []);
      setMitVerbiss(ziel.mitVerbiss !== false);
    } else {
      // Jedes neue Blatt startet ohne Verbiss - wer ihn braucht, hakt ihn an.
      setMitVerbiss(false);
      if (zielAbteilung !== abteilung.trim()) setArten(startBaumarten());
      setKreise([leererKreis(1)]);
      setAktiv(0);
      setGesendet([]);
    }

    datumRef.current = zielDatum; // sofort, damit laufende Ortungen es sehen
    setDatum(zielDatum);
    setAbteilung(zielAbteilung);
    setAbteilungEntwurf(zielAbteilung);
    setTrupp(zielTrupp);
    setGpsLaeuft(false);
    setSyncStatus("");
    setSyncGrund("");
  };

  /* Ein leeres Feld ist kein Aufnahmetag. Beim Bearbeiten des Datums meldet
     der Browser zwischendurch "" - wuerde das als eigenes Blatt durchgehen,
     landete die laufende Zaehlung unter einem leeren Schluessel und der
     eigentliche Tag faenge beim naechsten Umstellen leer an. Die Zahlen
     waeren dann scheinbar weg. */
  const datumWechseln = (neuesDatum) => {
    if (!neuesDatum || neuesDatum === datum) return;
    blattWechseln(neuesDatum, null, null);
  };

  /* Automatischer Abgleich: kurz nach der letzten Aenderung, damit nicht bei
     jedem einzelnen Tippen gesendet wird. Der Upload ueberschreibt gleiche
     Zeilen, darf also beliebig oft laufen.
     Die Funktion wird bewusst ueber eine Ref gehalten - so laeuft im Timer
     immer der aktuelle Stand, ohne den Timer bei jeder Aenderung neu zu setzen. */
  const synchronisierenRef = useRef(() => {});

  const synchronisieren = async () => {
    if (!kopf.trupp.trim()) return;

    const datum = normDatum(kopf.datum.trim());
    const flaeche = parseFloat(String(kopf.radius).replace(",", ".")) || 100;

    /* Nach Kreis + Baumart zusammenfassen. Taucht dieselbe Kombination zweimal
       auf - etwa weil eine Baumart doppelt in der Liste steht - lehnt die
       Datenbank sonst das GESAMTE Paket ab ("ON CONFLICT DO UPDATE command
       cannot affect row a second time"), also auch alle einwandfreien Zeilen.
       Die Zahlen werden dabei addiert: zweimal "Kiefer" ist dieselbe Baumart. */
    const jeZeile = new Map();

    kreise.forEach((kreis) =>
      arten.forEach((art) => {
        const zahl = kreis.counts[art.id] || { v: 0, u: 0 };
        if (!zahl.v && !zahl.u) return;

        const schluessel = `${kreis.nr}|${art.name.trim().toLowerCase()}`;
        const vorhanden = jeZeile.get(schluessel);
        if (vorhanden) {
          vorhanden.verbissen += zahl.v;
          vorhanden.unverbissen += zahl.u;
          return;
        }

        const zeile = {
          trupp: kopf.trupp.trim(),
          abteilung: kopf.abteilung.trim() || null,
          kreisflaeche: flaeche,
          kreis: kreis.nr,
          baumart: art.name.trim(),
          verbissen: zahl.v,
          unverbissen: zahl.u,
          ohne_verbiss: !mitVerbiss,
          /* Standort IMMER mitgeben, notfalls als null. Beim Sammel-Einfuegen
             verlangt PostgREST, dass alle Objekte dieselben Felder haben -
             sonst lehnt es das ganze Paket ab ("All object keys must match").
             Genau das passierte, sobald ein Kreis eine Ortung hatte und ein
             anderer nicht. */
          lat: kreis.lat ?? null,
          lon: kreis.lon ?? null,
          genauigkeit_m: kreis.acc ?? null,
        };
        // Fuer alle Zeilen gleich, bleibt also einheitlich. Nicht als null
        // senden: die Spalte ist NOT NULL und faellt sonst auf heute zurueck.
        if (datum) zeile.aufnahmedatum = datum;
        jeZeile.set(schluessel, zeile);
      })
    );

    /* Korrekturen nach unten.

       Eine Zaehlbox auf 0 wird oben uebersprungen - sonst ginge fuer jede
       nicht angetippte Baumart in jedem Kreis eine Nullzeile hoch. Damit kam
       aber auch eine Berichtigung nie an: Wer sich verzaehlt und auf 0
       zurueckstellt, aendert nur sein Geraet, in der Datenbank blieb die alte
       Zahl stehen. Dasselbe galt fuer eine geloeschte Baumart oder einen
       geloeschten Probekreis.

       Das Blatt merkt sich deshalb, welche Kombinationen es schon einmal
       hochgeladen hat. Steht dort jetzt nichts mehr, geht ausdruecklich eine
       0 hoch - fachlich auch das richtige: "nachgesehen, nichts da" ist etwas
       anderes als "nicht nachgesehen". Danach wird der Eintrag vergessen,
       damit nicht dauerhaft Nullen mitlaufen. */
    const nullZeilen = gesendet
      .filter((e) => !jeZeile.has(`${e.kreis}|${e.baumart.trim().toLowerCase()}`))
      .map((e) => {
        const kreis = kreise.find((k) => k.nr === e.kreis);
        const zeile = {
          trupp: kopf.trupp.trim(),
          abteilung: kopf.abteilung.trim() || null,
          kreisflaeche: flaeche,
          kreis: e.kreis,
          baumart: e.baumart,
          verbissen: 0,
          unverbissen: 0,
          ohne_verbiss: !mitVerbiss,
          lat: kreis?.lat ?? null,
          lon: kreis?.lon ?? null,
          genauigkeit_m: kreis?.acc ?? null,
        };
        if (datum) zeile.aufnahmedatum = datum;
        return zeile;
      });

    const zeilen = [...jeZeile.values(), ...nullZeilen];

    if (!zeilen.length) {
      setSyncStatus("");
      return;
    }

    setSendet(true);
    setSyncStatus("sync");
    try {
      const ergebnis = await zeilenHochladen(zeilen);
      if (ergebnis.ok) {
        setSyncStatus("ok");
        setSyncGrund("");
        /* Gemerkt wird nur, was jetzt Zahlen hat. Die eben verschickten
           Nullen fallen damit heraus - sie sind angekommen und muessen nicht
           weiter mitgeschleppt werden. */
        setGesendet(
          [...jeZeile.values()].map((z) => ({ kreis: z.kreis, baumart: z.baumart })),
        );
      } else if (istSchlafend(ergebnis.status)) {
        // Schlafende Datenbank ist kein Fehler, nur Warten - und der
        // Wiederholungsversuch laeuft ohnehin schon von selbst.
        setSyncStatus("schlaeft");
        setSyncGrund("");
      } else {
        setSyncStatus("err");
        setSyncGrund(`${ergebnis.status}${ergebnis.grund ? ": " + ergebnis.grund : ""}`);
      }
    } catch (fehler) {
      setSyncStatus("offline");
      setSyncGrund(fehler?.message || "");
    } finally {
      setSendet(false);
    }
  };
  synchronisierenRef.current = synchronisieren;

  useEffect(() => {
    if (!geladen) return;
    const timer = setTimeout(() => synchronisierenRef.current(), SYNC_VERZOEGERUNG);
    return () => clearTimeout(timer);
    // Einzelwerte als Abhaengigkeiten, nicht das zusammengesetzte kopf-Objekt:
    // das waere bei jedem Neuzeichnen neu und wuerde den Timer endlos neu
    // setzen - der Abgleich liefe dann im Kreis.
  }, [trupp, abteilung, datum, radius, arten, kreise, geladen]);

  // Sobald wieder Netz da ist, liegengebliebene Zeilen nachschicken.
  useEffect(() => {
    const nachholen = () => synchronisierenRef.current();
    window.addEventListener("online", nachholen);
    return () => window.removeEventListener("online", nachholen);
  }, []);

  /* Nach einem misslungenen Abgleich in Ruhe weiterprobieren. Ohne Knopf zum
     Nachhelfen darf ein Fehlversuch sonst liegen bleiben, bis zufaellig die
     naechste Zaehlung kommt. Das "online"-Ereignis allein reicht nicht: im
     Wald wechselt der Empfang oft, ohne dass der Browser es meldet. */
  useEffect(() => {
    if (!["err", "offline", "schlaeft"].includes(syncStatus)) return;
    const timer = setInterval(() => synchronisierenRef.current(), 30000);
    return () => clearInterval(timer);
  }, [syncStatus]);

  // Hinweise blenden sich von selbst wieder aus.
  useEffect(() => {
    if (!hinweis) return;
    const timer = setTimeout(() => setHinweis(""), 2500);
    return () => clearTimeout(timer);
  }, [hinweis]);

  const aktuellerKreis = kreise[aktiv];
  const wert = (artId, feld) => aktuellerKreis?.counts?.[artId]?.[feld] ?? 0;

  // Alle drei Zaehl-Aenderungen wirken nur auf den gerade offenen Kreis.
  const aendere = (artId, feld, neuerWert) =>
    setKreise((alle) =>
      alle.map((kreis, i) => {
        if (i !== aktiv) return kreis;
        const zahl = { ...(kreis.counts[artId] || { v: 0, u: 0 }) };
        zahl[feld] = Math.max(0, neuerWert(zahl[feld]));
        return { ...kreis, counts: { ...kreis.counts, [artId]: zahl } };
      })
    );

  const plus = (artId, feld) => aendere(artId, feld, (alt) => alt + 1);
  const minus = (artId, feld) => aendere(artId, feld, (alt) => alt - 1);
  const setzen = (artId, feld, zahl) => aendere(artId, feld, () => zahl);

  /* Standort fuer einen Kreis holen - nur auf Antippen des 📍-Knopfes.

     Die Ortung kann bis zu 12 Sekunden brauchen. Wird in dieser Zeit der
     Aufnahmetag gewechselt, gehoert die Antwort nicht mehr zum offenen Blatt:
     sie wuerde sonst im falschen Tag landen (der Probekreis wird nur ueber
     seine Nummer gesucht, und die 1 gibt es an jedem Tag). Deshalb wird der
     Tag beim Start gemerkt und beim Eintreffen geprueft. */
  const holeStandort = async (nr) => {
    const fuerTag = datumRef.current;
    setGpsLaeuft(true);
    try {
      const { breite, laenge, genauigkeit } = await ortung();
      if (datumRef.current !== fuerTag) return; // Tag inzwischen gewechselt
      setKreise((alle) =>
        alle.map((kreis) =>
          kreis.nr === nr ? { ...kreis, lat: breite, lon: laenge, acc: genauigkeit } : kreis
        )
      );
    } catch (fehler) {
      if (datumRef.current !== fuerTag) return;
      setHinweis(t(fehler.grund === "kein-gps" ? "Kein GPS auf diesem Gerät" : "Standort nicht verfügbar"));
    } finally {
      setGpsLaeuft(false);
    }
  };

  /* Neue Kreise werden bewusst OHNE Ortung angelegt. Frueher holte die App
     den Standort bei jedem neuen Kreis von selbst - dadurch stand an jedem
     Kreis und jedem Tag eine Koordinate, ob gewollt oder nicht. Der Standort
     kommt jetzt nur noch auf Antippen des 📍-Knopfes. */
  const neuerKreis = () => {
    const nr = Math.max(...kreise.map((k) => k.nr)) + 1;
    setKreise((alle) => [...alle, leererKreis(nr)]);
    setAktiv(kreise.length);
  };

  // Fehlende niedrigere Nummer vorne einfuegen (z.B. wenn die Zaehlung bei 2 beginnt).
  const kreisDavor = () => {
    const nr = Math.min(...kreise.map((k) => k.nr)) - 1;
    setKreise((alle) => [leererKreis(nr), ...alle]);
    setAktiv(0);
  };

  /* Eine Zaehlung aus der Datenbank zurueck in die Zaehlboxen holen.

     Bisher floss alles nur nach oben: was hochgeladen war, liess sich auf
     einem anderen Geraet zwar ansehen, aber nicht mehr anfassen. Wer ein
     neues Handy hat, den Speicher geleert hat oder eine alte Zahl
     richtigstellen will, stand vor leeren Boxen.

     Gefragt wird nach Person und Gebiet, nicht nach dem Tag. Der Tag faengt
     seit neuestem immer bei heute an, und fuer heute steht meist noch
     nichts drin - ein Knopf, der dann "nichts gefunden" sagt und einen mit
     der Frage sitzen laesst, welcher Tag es denn war, ist keine Hilfe.
     Steht fuer den offenen Tag etwas da, kommt es sofort; sonst werden die
     Tage angeboten, an denen es etwas gibt.

     Angeboten wird das alles nur bei leerem Blatt. Ein Blatt mit Zahlen zu
     ueberschreiben waere der eine Handgriff, der wirklich etwas kaputt
     macht. */
  const zeilenUebernehmen = (zeilen) => {
    /* Die Baumartenliste bleibt stehen und waechst nur nach unten. Sonst
       verschwaenden die gewohnten Arten, sobald ein Blatt sie nicht
       enthaelt. */
    const listeArten = [...arten];
    const artId = (name) => {
      const sauber = String(name ?? "").trim();
      const treffer = listeArten.find((a) => a.name.trim().toLowerCase() === sauber.toLowerCase());
      if (treffer) return treffer.id;
      const neu = { id: `db${listeArten.length}-${Date.now()}`, name: sauber };
      listeArten.push(neu);
      return neu.id;
    };

    const jeKreis = new Map();
    zeilen.forEach((z) => {
      const kreis =
        jeKreis.get(z.kreis) || { nr: z.kreis, counts: {}, lat: null, lon: null, acc: null };
      kreis.counts[artId(z.baumart)] = {
        v: Number(z.verbissen) || 0,
        u: Number(z.unverbissen) || 0,
      };
      if (z.lat != null && z.lon != null) {
        kreis.lat = Number(z.lat);
        kreis.lon = Number(z.lon);
        kreis.acc = z.genauigkeit_m == null ? null : Number(z.genauigkeit_m);
      }
      jeKreis.set(z.kreis, kreis);
    });

    const geholteKreise = [...jeKreis.values()].sort((a, b) => a.nr - b.nr);
    const flaeche = Number(zeilen[0].kreisflaeche);

    setArten(listeArten);
    setKreise(geholteKreise);
    setAktiv(geholteKreise.length - 1);
    /* Die geholten Kombinationen gelten als schon hochgeladen. Ohne das
       kaeme eine Korrektur auf 0 hinterher nicht in der Datenbank an - sie
       wird nur fuer Zeilen verschickt, von denen die App weiss, dass sie
       dort stehen. */
    setGesendet(zeilen.map((z) => ({ kreis: z.kreis, baumart: z.baumart })));
    if (flaeche) setRadius(String(flaeche));

    const pflanzen = zeilen.reduce(
      (summe, z) => summe + (Number(z.verbissen) || 0) + (Number(z.unverbissen) || 0),
      0,
    );
    setHinweis(
      t("{kreise} Probekreise mit {pflanzen} Pflanzen geholt", {
        kreise: geholteKreise.length,
        pflanzen,
      }),
    );
  };

  const blattZurueckholen = async () => {
    const person = kopf.trupp.trim();
    const gebiet = kopf.abteilung.trim();
    const tag = normDatum(kopf.datum.trim());
    if (!person) {
      setHinweis(t("Dafür braucht es eine Person"));
      return;
    }

    setHoltBlatt(true);
    setAngeboteneTage([]);
    try {
      // Ohne Tag gefragt - welcher es war, soll die App ja gerade sagen.
      const { zeilen } = await ergebnisEinePerson(person, gebiet, null);

      const fuerDenTag = zeilen.filter((z) => z.aufnahmedatum === tag);
      if (fuerDenTag.length) {
        zeilenUebernehmen(fuerDenTag);
        return;
      }

      if (!zeilen.length) {
        setHinweis(
          t("{wer}: nichts in der Datenbank", {
            wer: `${person}${gebiet ? ` · ${gebiet}` : ` · ${t("ohne Gebiet")}`}`,
          }),
        );
        return;
      }

      const jeTag = new Map();
      zeilen.forEach((z) => {
        const eintrag =
          jeTag.get(z.aufnahmedatum) || { datum: z.aufnahmedatum, kreise: new Set(), pflanzen: 0 };
        eintrag.kreise.add(z.kreis);
        eintrag.pflanzen += (Number(z.verbissen) || 0) + (Number(z.unverbissen) || 0);
        jeTag.set(z.aufnahmedatum, eintrag);
      });
      setAngeboteneTage(
        [...jeTag.values()]
          .map((e) => ({ datum: e.datum, kreise: e.kreise.size, pflanzen: e.pflanzen }))
          .sort((a, b) => b.datum.localeCompare(a.datum)),
      );
      setHinweis("");
    } catch (fehler) {
      setHinweis(fehler?.message || t("Abruf fehlgeschlagen"));
    } finally {
      setHoltBlatt(false);
    }
  };

  /* Einen angebotenen Tag antippen: Datum umstellen und gleich holen. */
  const tagHolen = async (zielDatum) => {
    setAngeboteneTage([]);
    blattWechseln(zielDatum, null, null);
    setHoltBlatt(true);
    try {
      const { zeilen } = await ergebnisEinePerson(
        kopf.trupp.trim(),
        kopf.abteilung.trim(),
        zielDatum,
      );
      if (zeilen.length) zeilenUebernehmen(zeilen);
      else setHinweis(t("Für diesen Tag steht doch nichts da"));
    } catch (fehler) {
      setHinweis(fehler?.message || t("Abruf fehlgeschlagen"));
    } finally {
      setHoltBlatt(false);
    }
  };

  const artHinzufuegen = (name) => {
    const sauber = (name ?? neueArt).trim();
    if (!sauber) return;
    if (arten.some((art) => art.name.toLowerCase() === sauber.toLowerCase())) {
      setHinweis(t("{art} ist schon in der Liste", { art: sauber }));
      setNeueArt("");
      return;
    }
    setArten((alle) => [...alle, { id: `a${Date.now()}`, name: sauber }]);
    // Wer eine Art dazunimmt, will sie beim naechsten Blatt meist wieder.
    merkeArten(VERJ_ARTEN_SCHLUESSEL, [sauber], true);
    setNeueArt("");
  };

  const csvKopieren = async () => {
    const alsTabulator = baueTabelle(kopf, arten, kreise, mitVerbiss, "\t");
    if (!alsTabulator) {
      setHinweis(t("Noch nichts gezählt"));
      return;
    }
    setCsvText(baueTabelle(kopf, arten, kreise, mitVerbiss, ";"));
    try {
      await navigator.clipboard.writeText(alsTabulator);
      setHinweis(t("Kopiert – in Excel-Zelle A2 einfügen, fällt direkt in die Spalten"));
    } catch {
      setHinweis(t("Text unten markieren und kopieren"));
    }
  };

  /* Gibt die Aufnahme als echte Excel-Datei (.xlsx) heraus.

     Eine Web-App kann Excel nicht selbst starten - das laesst kein Browser zu.
     Am naechsten dran ist der Teilen-Dialog des Handys: dort steht Excel als
     Ziel, ein Tipp und die Tabelle ist offen. Gibt es den Dialog nicht (z.B.
     am Rechner), wird die Datei heruntergeladen; ein Doppelklick oeffnet sie
     dann in Excel. Klappt beides nicht, bleibt der Text zum Kopieren. */
  const excelDatei = async () => {
    const zeilen = baueZeilen(kopf, arten, kreise, mitVerbiss);
    if (!zeilen) {
      setHinweis(t("Noch nichts gezählt"));
      return;
    }

    const name = `${t("Zählung")}_${kopf.trupp || t("Aufnahme")}.xlsx`;
    const blob = baueXlsx(zeilen, t("Zählung"));

    // Teilen-Dialog, falls das Geraet Dateien teilen kann.
    try {
      if ((await weitergebenDatei(blob, name, t("Zählung"))) !== "gespeichert") return;
      setHinweis(t("Excel-Datei gespeichert – in den Downloads antippen"));
    } catch {
      setCsvText(baueTabelle(kopf, arten, kreise, mitVerbiss, ";"));
      setHinweis(t("Datei hier nicht möglich – Text unten markieren und kopieren"));
    }
  };

  /* Die eigenen Probekreise als GeoJSON - dasselbe Format wie in der
     gemeinsamen Auswertung, nur aus dem Blatt auf diesem Geraet statt aus
     der Datenbank. Nuetzlich, bevor etwas hochgeladen ist: direkt nach der
     Aufnahme im Bestand, ohne Netz.

     Die oertlichen Kreise tragen ihre Genauigkeit unter "acc", die
     Datenbankzeilen unter "genauigkeit" - hier wird umgeschrieben, damit
     beide Wege denselben Erzeuger benutzen und dieselbe Datei herauskommt. */
  const geodaten = async () => {
    const flaeche = parseFloat(String(kopf.radius).replace(",", ".")) || 100;
    const datum = normDatum(kopf.datum.trim());

    const fuerDatei = kreise
      .filter((kreis) => kreis.lat != null && kreis.lon != null)
      .map((kreis) => {
        let verbissen = 0;
        let unverbissen = 0;
        let baumarten = 0;
        arten.forEach((art) => {
          const zahlen = kreis.counts?.[art.id];
          if (!zahlen || (!zahlen.v && !zahlen.u)) return;
          baumarten += 1;
          verbissen += zahlen.v ?? 0;
          unverbissen += zahlen.u ?? 0;
        });
        return {
          trupp: kopf.trupp.trim(),
          abteilung: kopf.abteilung.trim(),
          datum: datum ?? "",
          kreis: kreis.nr,
          flaeche,
          lat: kreis.lat,
          lon: kreis.lon,
          genauigkeit: kreis.acc ?? null,
          baumarten,
          verbissen,
          unverbissen,
        };
      });

    if (!fuerDatei.length) {
      setHinweis(
        kreise.length === 1
          ? t("Für den Probekreis ist kein Standort erfasst – 📍 antippen")
          : t("Kein Probekreis hat einen Standort – 📍 antippen"),
      );
      return;
    }

    const name = geoDateiname(kopf);
    const text = JSON.stringify(baueGeoJsonKreise(fuerDatei), null, 2);
    const blob = new Blob([text], { type: "application/geo+json" });
    const ohne = kreise.length - fuerDatei.length;
    const meldung =
      t("{n} Probekreise gespeichert", { n: fuerDatei.length }) +
      (ohne ? t(" – {n} ohne Standort weggelassen", { n: ohne }) : "");

    if ((await weitergebenDatei(blob, name, t("Zählung"))) !== "gespeichert") return;
    setHinweis(meldung);
  };

  const ergebnisLaden = async (nurEigene) => {
    setErgebnisLaedt(true);
    setErgebnisFehler(null);
    const abteilung = kopf.abteilung.trim();
    const datum = normDatum(kopf.datum.trim());

    try {
      if (nurEigene) {
        const person = kopf.trupp.trim();
        const { auswertung, zeilen, kreiseGesamt } = await ergebnisEinePerson(
          person,
          abteilung,
          datum
        );
        auswertung.sort((a, b) => b.gesamt - a.gesamt);
        setErgebnis(auswertung);
        setPersonen(person ? [{ name: person, kreise: kreiseGesamt }] : []);
        setRohzeilen(
          zeilen
            .map((z) => ({ ...z, trupp: person }))
            .sort((a, b) => a.kreis - b.kreis || String(a.baumart).localeCompare(String(b.baumart)))
        );
        return;
      }

      const { auswertung, zeilen } = await ergebnisAllePersonen(abteilung, datum);
      auswertung.sort((a, b) => Number(b.gesamt) - Number(a.gesamt));
      setErgebnis(auswertung);

      // Je Person zaehlen, wie viele verschiedene Kreise sie beigesteuert hat.
      const jePerson = new Map();
      zeilen.forEach((z) => {
        if (!jePerson.has(z.trupp)) jePerson.set(z.trupp, new Set());
        jePerson.get(z.trupp).add(z.kreis);
      });
      setPersonen(
        [...jePerson.entries()]
          .map(([name, kreisNummern]) => ({ name, kreise: kreisNummern.size }))
          .sort((a, b) => a.name.localeCompare(b.name))
      );

      setRohzeilen(
        [...zeilen].sort(
          (a, b) =>
            String(a.trupp).localeCompare(String(b.trupp)) ||
            a.kreis - b.kreis ||
            String(a.baumart).localeCompare(String(b.baumart))
        )
      );
    } catch (fehler) {
      /* Drei verschiedene Ursachen, drei verschiedene Antworten: schlafende
         Datenbank (warten), abgelehnter Abruf (Fehler melden), gar kein Netz
         (spaeter nochmal). Vorher las sich alles gleich. */
      const meldung = fehler?.message ?? "";
      setErgebnisFehler(
        fehler?.vomServer ? meldung : t("Kein Netz – Ergebnis kann gerade nicht geladen werden"),
      );
    } finally {
      setErgebnisLaedt(false);
    }
  };

  const ergebnisOeffnen = () => {
    setErgebnis([]);
    setRohzeilen([]);
    setNurDiesePerson(false);
    ergebnisLaden(false);
  };

  /* 16 px ist keine Geschmacksfrage: Darunter zoomt iOS beim Antippen in
     das Feld hinein, und man steht im Bestand erst einmal in einer
     vergroesserten Seite. Mit der Hoehe kommt das Feld ausserdem auf ein
     Ziel, das man mit Handschuh trifft. */
  const feldStil = {
    background: "transparent",
    border: "none",
    borderBottom: `1px solid ${farben.line}`,
    color: farben.text,
    padding: "9px 0",
    fontSize: 16,
    width: "100%",
    outline: "none",
  };

  const pfeil = {
    background: "none",
    border: "none",
    color: farben.text,
    fontSize: 26,
    cursor: "pointer",
    padding: "8px 12px",
    minWidth: 48,
  };
  const kreisKnopf = {
    background: farben.surfaceHi,
    border: `1px solid ${farben.line}`,
    color: farben.text,
    borderRadius: 10,
    padding: "11px 10px",
    fontSize: 12,
    cursor: "pointer",
    whiteSpace: "nowrap",
  };

  const leisteKnopf = {
    flex: 1,
    background: "none",
    border: `1px solid ${farben.line}`,
    color: farben.text,
    borderRadius: 12,
    padding: "14px 0",
    fontSize: 14,
    cursor: "pointer",
  };

  const pflanzenImKreis = arten.reduce(
    (summe, art) => summe + wert(art.id, "v") + wert(art.id, "u"),
    0
  );
  const hatZahlen = (artId) =>
    kreise.some((kreis) => {
      const zahl = kreis.counts[artId];
      return zahl && (zahl.v > 0 || zahl.u > 0);
    });
  const kleinsteNr = Math.min(...kreise.map((k) => k.nr));

  // Alles, was an diesem Tag bisher gezaehlt wurde - fuer die Rueckfrage
  // beim Wechsel der Person.
  const gezaehltHeute = kreise.reduce(
    (summe, kreis) =>
      summe +
      Object.values(kreis.counts ?? {}).reduce((s, z) => s + (z?.v ?? 0) + (z?.u ?? 0), 0),
    0,
  );

  /* Liegt das Blatt auf einem anderen Tag als heute? Ein Datum in der
     Zukunft zaehlt genauso - auch das ist ein Vertipper und faellt sonst
     nicht auf. */
  /* Ueber Mitternacht hinweg.

     Der Tag wird beim Oeffnen gesetzt, nicht waehrend die App laeuft. Eine
     App vom Startbildschirm wird aber selten beendet - sie liegt ueber
     Nacht im Hintergrund. Am naechsten Morgen stimmt der Tag im Feld nicht
     mehr, und ohne Anlass zeichnet React nichts neu: der Streifen bliebe
     unsichtbar, bis die erste Pflanze gezaehlt ist - und die waere dann
     schon im Blatt von gestern.

     Umgestellt wird bewusst NICHT von selbst. Wer um 23:55 mitten in einem
     Probekreis steht, soll um 00:05 nicht unversehens in einem anderen
     Blatt weiterzaehlen. Nachsehen und hinweisen, entscheiden laesst der
     Mensch. */
  const [, neuZeichnen] = useState(0);
  useEffect(() => {
    const nachsehen = () => neuZeichnen((n) => n + 1);
    document.addEventListener("visibilitychange", nachsehen);
    return () => document.removeEventListener("visibilitychange", nachsehen);
  }, []);

  const heuteIst = heute();
  const fremderTag = Boolean(datum) && datum !== heuteIst;
  /* Wer bewusst einen anderen Tag gewaehlt hat (Nachtragen von gestern),
     bestaetigt das einmal; danach bleibt nur eine schmale Zeile stehen.
     Gemerkt wird der bestaetigte Tag - ein anderer Tag fragt wieder. */
  const [tagBestaetigt, setTagBestaetigt] = useState("");
  const tagGewollt = fremderTag && tagBestaetigt === datum;

  /* Rueckfrage beim Wechsel der Person.

     Ein Blatt gehoert zu einer Person an einem Tag in einem Gebiet. Der
     Buchstabe wechselt also das Blatt, genau wie Datum und Gebiet: Der neue
     faengt leer an, die bisherigen Zahlen bleiben beim alten und werden
     nicht noch einmal unter dem neuen eingetragen.

     Gefragt wird einmal je Blatt. Beim Durchklicken bei jedem Buchstaben
     erneut zu fragen, waere nur noch im Weg. */
  const gewarnt = useRef("");

  const personWarnung = (alt, neu) => {
    if (gezaehltHeute === 0) return "";
    if (gewarnt.current === blattSchluessel(alt, datum, abteilung)) return "";
    return (
      t("Auf diesem Blatt sind {n} Pflanzen gezählt – {blatt}.", {
        n: gezaehltHeute,
        blatt: `${alt}, ${datum}${abteilung.trim() ? `, ${abteilung.trim()}` : ""}`,
      }) +
      "\n\n" +
      t(
        "{neu} fängt mit einem leeren Blatt an. Die Zahlen bleiben bei {alt} und gehen nicht verloren; zurückstellen holt sie wieder.",
        { neu, alt },
      ) +
      "\n\n" +
      t("Zu {neu} wechseln?", { neu })
    );
  };

  const personWechseln = (buchstabe) => {
    if (gezaehltHeute > 0 && trupp) {
      gewarnt.current = blattSchluessel(trupp, datum, abteilung);
    }
    if (!trupp) {
      // Noch keine Person gewaehlt: das offene Blatt bekommt einfach ihren
      // Buchstaben, statt ein zweites danebenzustellen.
      setTrupp(buchstabe);
      return;
    }
    blattWechseln(null, null, buchstabe);
  };

  /* Gebiet uebernehmen - erst beim Verlassen des Feldes.

     Steht auf dem Blatt schon eine Zaehlung, wird gefragt: Ein anderes
     Gebiet bekommt ein eigenes, leeres Blatt, und die bisherigen Zahlen
     bleiben bei ihrem. Verloren geht dabei nichts - zurueckstellen holt sie
     wieder hervor. Wer sich nur vertippt hat, soll das nicht ungewollt
     ausloesen und kann abbrechen. */
  const abteilungUebernehmen = () => {
    const ziel = abteilungEntwurf.trim();
    if (ziel === abteilung.trim()) {
      setAbteilungEntwurf(abteilung);
      return;
    }
    if (gezaehltHeute > 0) {
      const bisher = abteilung.trim() || t("ohne Gebiet");
      const weiter = window.confirm(
        t("Auf diesem Blatt sind {n} Pflanzen gezählt – {blatt}.", {
          n: gezaehltHeute,
          blatt: `${bisher}, ${datum}`,
        }) +
          "\n\n" +
          t(
            "„{ziel}“ bekommt ein eigenes, leeres Blatt. Die Zahlen bleiben bei {bisher} und gehen nicht verloren; zurückstellen holt sie wieder.",
            { ziel, bisher },
          ) +
          "\n\n" +
          t("Zu „{ziel}“ wechseln?", { ziel }),
      );
      if (!weiter) {
        setAbteilungEntwurf(abteilung);
        return;
      }
    }
    blattWechseln(null, ziel, null);
  };

  const syncText = () => {
    if (!kopf.trupp.trim()) return t("Person eintragen – dann wird automatisch abgeglichen");
    if (sendet) return t("Gleicht ab ...");
    if (syncStatus === "ok") return t("✓ Abgeglichen");
    if (syncStatus === "schlaeft")
      return t("Datenbank schläft – Zahlen sind gesichert und werden nachgetragen");
    if (syncStatus === "err") return t("Abgleich fehlgeschlagen – wird erneut versucht");
    if (syncStatus === "offline")
      return t("Kein Netz – wird nachgeholt, sobald wieder Empfang da ist");
    return t("Noch nichts gezählt");
  };
  const syncFarbe =
    syncStatus === "err" || syncStatus === "offline" || syncStatus === "schlaeft"
      ? farben.verb
      : syncStatus === "ok"
        ? farben.unverb
        : farben.muted;

  return (
    <div
      style={{
        color: farben.text,
        fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        padding: `14px 14px ${leisteHoehe + 16}px`,
        maxWidth: 560,
        margin: "0 auto",
      }}
    >
      {/* Person, Tag, Abteilung und Flaeche werden einmal je Gebiet gesetzt
          und stehen danach nur als eine Zeile da: Die Zaehlknoepfe sollen
          ohne Scrollen auf dem ersten Bildschirm stehen. */}
      {einrichtenOffen ? (
        <div style={{ marginBottom: 12 }}>
      {/* Anonym mit Buchstaben oder mit Namen - je Handy gemerkt. */}
      <div role="radiogroup" aria-label={t("PERSON")} style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        {[
          ["anonym", t("Anonym (A–Z)")],
          ["name", t("Mit Namen")],
        ].map(([id, text]) => (
          <button
            key={id}
            role="radio"
            aria-checked={personModus === id}
            onClick={() => {
              setPersonModus(id);
              merkePersonModus(id);
            }}
            style={{
              flex: 1,
              background: personModus === id ? farben.surfaceHi : "transparent",
              border: `1px solid ${personModus === id ? farben.text : farben.line}`,
              color: personModus === id ? farben.text : farben.muted,
              borderRadius: 10,
              padding: "10px 0",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {text}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 12, marginBottom: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {personModus === "name" ? (
            <NamenWahl wert={kopf.trupp} setWert={personWechseln} warnen={personWarnung} />
          ) : (
            <PersonWahl wert={kopf.trupp} setWert={personWechseln} warnen={personWarnung} />
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>{t("DATUM")}</div>
          <input
            type="date"
            style={
              fremderTag
                ? { ...feldStil, color: farben.warn, borderBottom: `1px solid ${farben.warn}` }
                : feldStil
            }
            value={kopf.datum}
            onChange={(e) => datumWechseln(e.target.value)}
          />
        </div>
      </div>

      {/* Gemerkte Namen zum Antippen - so wird ein Name nicht jedes Mal neu
          (und womoeglich anders) getippt. */}
      {personModus === "name" && gemerkteNamen().length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
          {gemerkteNamen().map((name) => {
            const an = name === kopf.trupp;
            return (
              <button
                key={name}
                onClick={() => {
                  if (an) return;
                  const ziel = nameUebernehmen(name);
                  const hinweis = kopf.trupp ? personWarnung(kopf.trupp, ziel) : "";
                  if (hinweis && !window.confirm(hinweis)) return;
                  personWechseln(ziel);
                }}
                aria-pressed={an}
                style={{
                  background: an ? farben.text : "transparent",
                  border: `1px solid ${an ? farben.text : farben.line}`,
                  color: an ? farben.bg : farben.text,
                  borderRadius: 999,
                  padding: "9px 12px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}
      {!kopf.trupp && (
        <div style={{ fontSize: 10, color: farben.muted, marginTop: -4, marginBottom: 10 }}>
          {t("Person wählen – ohne Person wird nichts abgeglichen.")}
        </div>
      )}

      <div style={{ display: "flex", gap: 12, marginBottom: 10 }}>
        <div style={{ flex: 2 }}>
          <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>
            {t("ABTEILUNG")}
          </div>
          <input
            style={feldStil}
            value={abteilungEntwurf}
            onChange={(e) => setAbteilungEntwurf(e.target.value)}
            onBlur={abteilungUebernehmen}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            placeholder={t("Name oder Nummer eintragen")}
            aria-label={t("ABTEILUNG")}
          />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>
            {t("FLÄCHE m²")}
          </div>
          <input
            style={feldStil}
            value={kopf.radius}
            onChange={(e) => setRadius(e.target.value)}
            inputMode="decimal"
            placeholder={t("Fläche in m²")}
            aria-label={t("FLÄCHE m²")}
          />
        </div>
      </div>

          <button
            onClick={() => setEinrichtenOffen(false)}
            style={{
              width: "100%",
              background: farben.surfaceHi,
              border: `1px solid ${farben.line}`,
              color: farben.text,
              borderRadius: 10,
              padding: "12px 0",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            {t("Fertig")}
          </button>
        </div>
      ) : (
        <button
          onClick={() => setEinrichtenOffen(true)}
          style={{
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            background: farben.surface,
            border: "none",
            borderRadius: 12,
            color: farben.text,
            padding: "10px 12px",
            marginBottom: 10,
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          <span style={{ minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>
              {kopf.trupp
                ? `${t("Person")} ${kopf.trupp} · ${zeigeDatum(kopf.datum)}`
                : `${t("Keine Person")} · ${zeigeDatum(kopf.datum)}`}
            </span>
            <span
              style={{
                display: "block",
                fontSize: 12,
                color: farben.muted,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {kopf.abteilung.trim() || t("ohne Abteilung")} · {kopf.radius || "–"} m²
            </span>
          </span>
          <span
            style={{
              flex: "0 0 auto",
              fontSize: 12,
              color: farben.muted,
              border: `1px solid ${farben.line}`,
              borderRadius: 8,
              padding: "10px 12px",
            }}
          >
            {t("ändern")}
          </span>
        </button>
      )}

      {/* Steht das Blatt auf einem anderen Tag, muss das die ganze Zeit zu
          sehen sein - nicht nur beim Oeffnen. */}
      {tagGewollt && (
        <div
          style={{
            display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8,
            fontSize: 12, color: farben.warn, marginBottom: 12, minHeight: 32,
          }}
        >
          <span style={{ minWidth: 0 }}>
            {t("Blatt für {datum}", { datum: zeigeDatum(kopf.datum) })}
          </span>
          <button
            onClick={() => datumWechseln(heuteIst)}
            style={{
              background: "transparent", border: `1px solid ${farben.warn}`, color: farben.warn,
              borderRadius: 8, padding: "6px 10px", fontSize: 12, cursor: "pointer", flexShrink: 0,
            }}
          >
            {t("Auf heute umstellen")}
          </button>
        </div>
      )}
      {fremderTag && !tagGewollt && (
        <div
          style={{
            /* Untereinander statt nebeneinander: neben dem Text blieb dem
               Knopf so wenig Platz, dass die Zeilen mitten im Wort
               umbrachen. Ueber die volle Breite ist er ausserdem mit dem
               Daumen leichter zu treffen. */
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            gap: 8,
            border: `1px solid ${farben.warn}`,
            borderRadius: 10,
            padding: "8px 10px",
            marginBottom: 12,
          }}
        >
          {/* Eine Frage statt zweier Tatsachen: Ob der Tag stimmt, weiss nur
              der Mensch davor - und darunter steht, was er dann tut. */}
          <div style={{ fontSize: 12, color: farben.warn, lineHeight: 1.5 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>
              {t("Zählst du für den {datum}?", { datum: zeigeDatum(kopf.datum) })}
            </div>
            <div style={{ opacity: 0.85 }}>
              {t("Heute ist {tag}, der {datum}.", {
                tag: wochentag(heuteIst),
                datum: zeigeDatum(heuteIst),
              })}
            </div>
            {/* Die Zeile steht immer da, nur ihr Text wechselt: Erschiene sie
                erst mit der ersten gezaehlten Pflanze, rutschten alle
                Zaehlknoepfe darunter nach unten. */}
            <div style={{ opacity: 0.85 }}>
              {gezaehltHeute > 0
                ? t("{n} Pflanzen stehen schon auf diesem Blatt.", { n: gezaehltHeute })
                : t("Noch nichts gezählt")}
            </div>
            <div style={{ opacity: 0.85, marginTop: 4 }}>
              {t("Wenn du für heute zählst, tippe auf „Auf heute umstellen“.")}
            </div>
          </div>
          <button
            onClick={() => datumWechseln(heuteIst)}
            style={{
              background: "transparent",
              border: `1px solid ${farben.warn}`,
              color: farben.warn,
              borderRadius: 8,
              padding: "10px 12px",
              fontSize: 13,
              width: "100%",
              cursor: "pointer",
            }}
          >
            {t("Auf heute umstellen")}
          </button>
          <button
            onClick={() => setTagBestaetigt(datum)}
            style={{
              background: "transparent",
              border: `1px solid ${farben.line}`,
              color: farben.text,
              borderRadius: 8,
              padding: "10px 12px",
              fontSize: 13,
              width: "100%",
              cursor: "pointer",
            }}
          >
            {t("Ja, für den {datum}", { datum: zeigeDatum(kopf.datum) })}
          </button>
        </div>
      )}

      {/* Bleibt beim Scrollen oben stehen. Feste Hoehe: Was hier erscheint
          (Ortung, Zahl), aendert nur Text, nie die Hoehe - sonst rutschten
          die Zaehlknoepfe darunter. Koordinaten kopieren steht unter „Mehr“. */}
      <div
        style={{
          position: "sticky",
          top: 0,
          zIndex: 5,
          background: farben.bg,
          padding: "4px 0 8px",
          margin: "0 -2px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            border: `1px solid ${farben.line}`,
            background: farben.surface,
            borderRadius: 12,
            padding: "4px 6px",
            height: 72,
            boxSizing: "border-box",
          }}
        >
          {aktiv === 0 ? (
            kleinsteNr > 1 ? (
              <button onClick={kreisDavor} style={kreisKnopf}>
                {t("Kreis davor")}
              </button>
            ) : (
              <button disabled aria-label={t("Voriger Kreis")} style={{ ...pfeil, color: farben.line, cursor: "default" }}>
                ‹
              </button>
            )
          ) : (
            <button onClick={() => setAktiv(aktiv - 1)} aria-label={t("Voriger Kreis")} style={pfeil}>
              ‹
            </button>
          )}

          <div style={{ textAlign: "center", minWidth: 0 }}>
            <div style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
              <span style={{ fontSize: 10, color: farben.muted, letterSpacing: 1 }}>{t("KREIS")} </span>
              <span style={{ fontSize: 22, fontWeight: 700 }}>{aktuellerKreis?.nr}</span>
              <span style={{ fontSize: 12, color: farben.muted }}>
                {" · "}
                {t("{n} Pflanzen", { n: pflanzenImKreis })}
              </span>
            </div>
            <button
              onClick={() => holeStandort(aktuellerKreis?.nr)}
              disabled={gpsLaeuft}
              style={{
                background: "none",
                border: "none",
                color: aktuellerKreis?.lat != null ? farben.unverb : farben.muted,
                fontSize: 12,
                cursor: "pointer",
                padding: "6px 8px",
                fontVariantNumeric: "tabular-nums",
                whiteSpace: "nowrap",
              }}
            >
              {gpsLaeuft
                ? "📍 …"
                : aktuellerKreis?.lat != null
                  ? `📍 ${aktuellerKreis.lat.toFixed(5)}, ${aktuellerKreis.lon.toFixed(5)}`
                  : t("📍 Standort erfassen")}
            </button>
          </div>

          {aktiv === kreise.length - 1 ? (
            <button onClick={neuerKreis} style={kreisKnopf}>
              {t("Neuer Kreis")}
            </button>
          ) : (
            <button
              onClick={() => setAktiv(Math.min(kreise.length - 1, aktiv + 1))}
              aria-label={t("Nächster Kreis")}
              style={pfeil}
            >
              ›
            </button>
          )}
        </div>
      </div>

      {/* Mit oder ohne Verbiss. Steht immer an derselben Stelle, damit man
          sofort sieht, was gilt. Umschalten nur bei leerem Blatt: sonst
          staenden auf einem Blatt Zaehlungen mit und ohne Verbissansprache,
          und der Verbiss-Anteil waere falsch. */}
      <button
        onClick={() => {
          if (gezaehltHeute > 0) return;
          setMitVerbiss(!mitVerbiss);
        }}
        role="switch"
        aria-checked={mitVerbiss}
        aria-disabled={gezaehltHeute > 0}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 12,
          background: "transparent",
          border: "none",
          color: farben.text,
          padding: "6px 2px 10px",
          cursor: gezaehltHeute > 0 ? "default" : "pointer",
          textAlign: "left",
        }}
      >
        <div
          style={{
            width: 26,
            height: 26,
            flex: "0 0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 8,
            border: `1px solid ${mitVerbiss ? farben.verb : farben.line}`,
            background: mitVerbiss ? farben.verb : "transparent",
            color: farben.bg,
            fontSize: 15,
            fontWeight: 700,
            opacity: gezaehltHeute > 0 ? 0.5 : 1,
          }}
        >
          {mitVerbiss ? "✓" : ""}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14 }}>{t("Verbiss mit erfassen")}</div>
          {/* Immer eine Zeile Erklaerung, nur der Text wechselt - nichts springt. */}
          <div style={{ fontSize: 11, color: farben.muted, lineHeight: 1.4 }}>
            {gezaehltHeute > 0
              ? t("Gesperrt – auf diesem Blatt ist schon gezählt")
              : mitVerbiss
                ? t("Je Art verbissen und unverbissen")
                : t("Ein Zählfeld je Art")}
          </div>
        </div>
      </button>

      {arten.length === 0 ? (
        <ArtenWahl
          vorschlaege={[]}
          tippNamen={[...START_BAUMARTEN, ...BAUMART_VORSCHLAEGE]}
          vorwaehlen={false}
          gemerkt={gemerkteArten(VERJ_ARTEN_SCHLUESSEL)}
          anzeigeName={artName}
          allgemein
          onFertig={(namen) => {
            merkeArten(VERJ_ARTEN_SCHLUESSEL, namen, true);
            const jetzt = Date.now();
            setArten(namen.map((name, i) => ({ id: `a${jetzt}${i}`, name })));
          }}
        />
      ) : (
        <>
      {/* Ohne Verbiss nur ein Feld je Art - dann passen zwei nebeneinander. */}
      <div
        style={
          mitVerbiss
            ? undefined
            : { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 8 }
        }
      >
      {arten.map((art) => (
        <div key={art.id} style={{ marginBottom: 10 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              marginBottom: 2,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 600 }}>{artName(art.name)}</div>
            <button
              onClick={() => {
                if (!hatZahlen(art.id)) setArten((alle) => alle.filter((a) => a.id !== art.id));
              }}
              disabled={hatZahlen(art.id)}
              title={
                hatZahlen(art.id)
                  ? t("Schon irgendwo gezählt – erst überall auf 0 setzen, dann entfernbar")
                  : undefined
              }
              style={{
                background: "none",
                border: "none",
                color: hatZahlen(art.id) ? farben.line : farben.muted,
                fontSize: 12,
                padding: "9px 4px",
                cursor: hatZahlen(art.id) ? "default" : "pointer",
              }}
            >
              {t("entfernen")}
            </button>
          </div>
          {mitVerbiss ? (
          <div style={{ display: "flex", gap: 8 }}>
            <ZaehlBox
              label={t("verbissen")}
              wert={wert(art.id, "v")}
              farbe={farben.verb}
              onPlus={() => plus(art.id, "v")}
              onMinus={() => minus(art.id, "v")}
              onSet={(zahl) => setzen(art.id, "v", zahl)}
              kompakt
            />
            <ZaehlBox
              label={t("unverbissen")}
              wert={wert(art.id, "u")}
              farbe={farben.unverb}
              onPlus={() => plus(art.id, "u")}
              onMinus={() => minus(art.id, "u")}
              onSet={(zahl) => setzen(art.id, "u", zahl)}
              kompakt
              gross
            />
          </div>
          ) : (
            <ZaehlBox
              label={t("gezählt")}
              wert={wert(art.id, "u")}
              farbe={farben.unverb}
              onPlus={() => plus(art.id, "u")}
              onMinus={() => minus(art.id, "u")}
              onSet={(zahl) => setzen(art.id, "u", zahl)}
              kompakt
            />
          )}
        </div>
      ))}
      </div>

      {/* Neue Baumarten selten, also eingeklappt: Die Vorschlaege allein
          waren hoeher als ein Bildschirm. */}
      {artenOffen ? (
        <div style={{ marginTop: 8 }}>
          {/* Was diese Person schon einmal gezaehlt hat, zum Antippen. Schon
              im Blatt Stehendes bleibt mit Haken an seinem Platz, statt zu
              verschwinden - sonst rutschten die uebrigen Knoepfe nach. */}
          {(() => {
            const zuletzt = gemerkteArten(VERJ_ARTEN_SCHLUESSEL);
            if (!zuletzt.length) return null;
            return (
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6, marginBottom: 6 }}>
                  {t("ZULETZT GEZÄHLT")}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {zuletzt.map((name) => {
                    const schonDa = arten.some(
                      (art) => art.name.toLowerCase() === name.toLowerCase(),
                    );
                    return (
                      <button
                        key={name}
                        onClick={() => !schonDa && artHinzufuegen(name)}
                        disabled={schonDa}
                        style={{
                          background: schonDa ? farben.surfaceHi : "transparent",
                          border: `1px solid ${schonDa ? farben.line : farben.unverb}`,
                          color: schonDa ? farben.muted : farben.text,
                          borderRadius: 999,
                          padding: "9px 12px",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: schonDa ? "default" : "pointer",
                        }}
                      >
                        <span style={{ display: "inline-block", width: "1.1em" }}>
                          {schonDa ? "✓" : "+"}
                        </span>
                        {artName(name)}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
      <div style={{ fontSize: 11, color: farben.muted }}>
        {t("Alles zählbar, z. B. Eiche oder Brombeere")}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          style={{ ...feldStil, flex: 1 }}
          value={neueArt}
          onChange={(e) => setNeueArt(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && artHinzufuegen()}
          placeholder={t("Art eintragen")}
          aria-label={t("Art eintragen")}
        />
        <button
          onClick={() => artHinzufuegen()}
          style={{
            background: farben.surfaceHi,
            border: `1px solid ${farben.line}`,
            color: farben.text,
            borderRadius: 10,
            padding: "6px 14px",
            cursor: "pointer",
          }}
        >
          {t("Hinzufügen")}
        </button>
      </div>
      <TippVorschlaege
        text={neueArt}
        namen={[...gemerkteArten(VERJ_ARTEN_SCHLUESSEL), ...START_BAUMARTEN, ...BAUMART_VORSCHLAEGE]}
        ausschliessen={arten.map((art) => art.name)}
        anzeigeName={artName}
        onWahl={(name) => artHinzufuegen(name)}
      />

          <button
            onClick={() => setArtenOffen(false)}
            style={{ ...leisteKnopf, width: "100%", marginTop: 4, padding: "11px 0", fontSize: 13, color: farben.muted }}
          >
            {t("Schließen")}
          </button>
        </div>
      ) : (
        <button
          onClick={() => setArtenOffen(true)}
          style={{
            width: "100%",
            background: "transparent",
            border: `1px dashed ${farben.line}`,
            color: farben.muted,
            borderRadius: 12,
            padding: "13px 0",
            fontSize: 14,
            marginTop: 4,
            cursor: "pointer",
          }}
        >
          {t("+ Art")}
        </button>
      )}
        </>
      )}

      {csvText && (
        <div style={{ marginTop: 18 }}>
          <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6, marginBottom: 6 }}>
            {t(
              "Bereits kopiert – nur falls nötig hier markieren. Beim automatischen Kopieren fallen die Werte in Excel direkt in die Spalten; wird dieser Text von Hand kopiert, in Excel: Daten › Text in Spalten › Semikolon.",
            )}
          </div>
          <textarea
            readOnly
            value={csvText}
            onFocus={(e) => e.target.select()}
            style={{
              width: "100%",
              minHeight: 140,
              background: farben.surfaceHi,
              color: farben.text,
              border: `1px solid ${farben.line}`,
              borderRadius: 10,
              padding: 10,
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              fontSize: 12,
              lineHeight: 1.5,
            }}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button
              onClick={excelDatei}
              style={{ ...leisteKnopf, color: farben.muted, borderRadius: 10, padding: "10px 0", fontSize: 13 }}
            >
              {t("Als Datei versuchen")}
            </button>
            <button
              onClick={() => setCsvText(null)}
              style={{ ...leisteKnopf, color: farben.muted, borderRadius: 10, padding: "10px 0", fontSize: 13 }}
            >
              {t("Schließen")}
            </button>
          </div>
        </div>
      )}

      {hinweis && (
        <div style={{ marginTop: 14, fontSize: 13, color: farben.muted, textAlign: "center" }}>
          {hinweis}
        </div>
      )}

      {ergebnis !== null && (
        <ErgebnisAnsicht
          ergebnis={ergebnis}
          personen={personen}
          zeilen={rohzeilen}
          laedt={ergebnisLaedt}
          fehler={ergebnisFehler}
          nurDiesePerson={nurDiesePerson}
          kopf={kopf}
          onSchliessen={() => setErgebnis(null)}
          onAllePersonen={() => {
            setNurDiesePerson(false);
            ergebnisLaden(false);
          }}
          onNurDiesePerson={() => {
            setNurDiesePerson(true);
            ergebnisLaden(true);
          }}
          onAktualisieren={() => ergebnisLaden(nurDiesePerson)}
        />
      )}

      {/* „Mehr“: alles, was man beim Zaehlen selten braucht. Liegt ueber der
          Seite statt in ihr, damit Oeffnen und Schliessen nichts verschiebt. */}
      {mehrOffen && (
        <div
          onClick={() => setMehrOffen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 20,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 560,
              maxHeight: "85vh",
              overflowY: "auto",
              overscrollBehavior: "contain",
              background: farben.bg,
              borderTop: `1px solid ${farben.line}`,
              borderRadius: "16px 16px 0 0",
              padding: "12px 14px calc(16px + env(safe-area-inset-bottom, 0px))",
              boxSizing: "border-box",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{t("Mehr")}</div>
              <button
                onClick={() => setMehrOffen(false)}
                aria-label={t("Schließen")}
                style={{ background: "none", border: "none", color: farben.muted, fontSize: 22, padding: "8px 12px", marginRight: -12, cursor: "pointer" }}
              >
                ×
              </button>
            </div>

      <button
        onClick={ergebnisOeffnen}
        style={{
          width: "100%",
          background: "transparent",
          border: `1px solid ${farben.line}`,
          color: farben.text,
          borderRadius: 10,
          padding: "12px 0",
          fontSize: 14,
          marginBottom: 10,
          cursor: "pointer",
        }}
      >
        {t("Ergebnis aller Personen ansehen")}
      </button>


            <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6, margin: "4px 0 6px" }}>
              {t("SPEICHERN")}
            </div>
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              <button onClick={csvKopieren} style={leisteKnopf}>
                {t("CSV")}
              </button>
              <button onClick={excelDatei} style={leisteKnopf}>
                {t("Excel")}
              </button>
              <button onClick={geodaten} style={leisteKnopf}>
                {t("Geodaten")}
                <div style={{ fontSize: 10, opacity: 0.6, marginTop: 1 }}>GeoJSON</div>
              </button>
            </div>

            {aktuellerKreis?.lat != null && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6, marginBottom: 2 }}>
                  {t("STANDORT DIESES KREISES")}
                </div>
                <KoordinatenKopieren breite={aktuellerKreis.lat} laenge={aktuellerKreis.lon} />
              </div>
            )}

      <button
        onClick={() => setUebersichtOffen(!uebersichtOffen)}
        style={{
          width: "100%",
          background: "transparent",
          border: `1px solid ${farben.line}`,
          color: farben.text,
          borderRadius: 10,
          padding: "11px 0",
          fontSize: 13,
          marginBottom: uebersichtOffen ? 10 : 14,
          cursor: "pointer",
        }}
      >
        {uebersichtOffen ? t("Übersicht ausblenden") : t("Übersicht anzeigen")}
      </button>

      {uebersichtOffen && <UebersichtTabelle arten={arten} kreise={kreise} mitVerbiss={mitVerbiss} />}

      <button
        onClick={() => setStandorteOffen(!standorteOffen)}
        style={{
          width: "100%",
          background: "transparent",
          border: `1px solid ${farben.line}`,
          color: farben.text,
          borderRadius: 10,
          padding: "11px 0",
          fontSize: 13,
          marginBottom: standorteOffen ? 10 : 14,
          cursor: "pointer",
        }}
      >
        {standorteOffen ? t("Standorte ausblenden") : t("Standorte anzeigen")}
      </button>

      {standorteOffen && <StandortKarte kreise={kreise} />}

      {/* Holen nur bei leerem Blatt: ein Blatt mit Zahlen zu ueberschreiben
          waere der eine Handgriff, der wirklich etwas kaputt macht. Der Knopf
          bleibt aber stehen (gesperrt), sonst rutschen beim ersten Antippen
          alle Zaehlknoepfe darunter nach oben. */}
      {kopf.trupp.trim() && (
        <button
          onClick={blattZurueckholen}
          disabled={holtBlatt || gezaehltHeute > 0}
          style={{
            width: "100%",
            background: "transparent",
            border: `1px solid ${farben.line}`,
            color: farben.muted,
            opacity: gezaehltHeute > 0 ? 0.5 : 1,
            borderRadius: 10,
            padding: "11px 0",
            fontSize: 13,
            marginBottom: 14,
            cursor: holtBlatt || gezaehltHeute > 0 ? "default" : "pointer",
          }}
        >
          {holtBlatt
            ? t("Holt ...")
            : gezaehltHeute > 0
              ? t("Blatt hat schon Zahlen – Holen gesperrt")
              : t("Zählung aus der Datenbank holen")}
        </button>
      )}

      {/* Die Tage, an denen fuer diese Person in diesem Gebiet etwas
          dasteht. Antippen stellt das Datum um und holt gleich. */}
      {angeboteneTage.length > 0 && (
        <div style={{ marginTop: -6, marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: farben.muted, marginBottom: 6 }}>
            {t("Für {wer} steht etwas an diesen Tagen – antippen zum Holen:", {
              wer: `${kopf.trupp.trim()}${
                kopf.abteilung.trim() ? ` · ${kopf.abteilung.trim()}` : ""
              }`,
            })}
          </div>
          {angeboteneTage.map((tag) => (
            <button
              key={tag.datum}
              onClick={() => tagHolen(tag.datum)}
              style={{
                width: "100%",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                gap: 10,
                background: farben.surface,
                border: `1px solid ${farben.line}`,
                color: farben.text,
                borderRadius: 10,
                padding: "10px 12px",
                fontSize: 13,
                marginBottom: 6,
                cursor: "pointer",
              }}
            >
              <span>{zeigeDatum(tag.datum)}</span>
              <span style={{ fontSize: 11, color: farben.muted }}>
                {t("{kreise} Probekreise · {pflanzen} Pflanzen", {
                  kreise: tag.kreise,
                  pflanzen: tag.pflanzen,
                })}
              </span>
            </button>
          ))}
        </div>
      )}

          </div>
        </div>
      )}

      <div
        ref={leisteRef}
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          background: farben.surface,
          borderTop: `1px solid ${farben.line}`,
          /* Die untere Zeile des Geraets (Gestenleiste, Home-Indikator)
             liegt ueber der Seite. Ohne diesen Zuschlag sitzt der unterste
             Knopf darunter - gemessen wird die Leiste ohnehin, der Inhalt
             rueckt also mit. */
          padding: "8px 14px calc(8px + env(safe-area-inset-bottom, 0px))",
          maxWidth: 560,
          margin: "0 auto",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {/* Nur Anzeige, kein Knopf: der Abgleich laeuft von selbst und wird
            nach einem Fehlversuch von allein wiederholt. Zwei Zeilen Platz
            fest reserviert, damit die Leiste beim Statuswechsel gleich hoch
            bleibt. */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 11,
            color: syncFarbe,
            lineHeight: 1.35,
            minHeight: 30,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
          }}
        >
          {syncText()}
          {/* Klartext-Grund, damit man bei Problemen nicht raten muss. */}
          {syncGrund && (syncStatus === "err" || syncStatus === "offline") && (
            <div style={{ fontSize: 10, opacity: 0.85, marginTop: 2, wordBreak: "break-word" }}>
              {syncGrund}
            </div>
          )}
        </div>
        <button
          onClick={() => setMehrOffen(true)}
          style={{ ...leisteKnopf, flex: "0 0 auto", padding: "12px 18px" }}
        >
          {t("Mehr")} ▴
        </button>
        </div>
      </div>
    </div>
  );
}
