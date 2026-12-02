import { useState, useEffect, useRef } from "react";
import { farben } from "./konfiguration.js";
import { zahl, grundflaeche, volumen, mittel, wzpAuswerten, alleArten, flaechenGesamt } from "./baum/berechnung.js";
import {
  laden,
  speichern,
  leererStand,
  hatDaten,
  neueAufnahme,
  vorigeZuruecklegen,
  vorigeDa,
  vorigeHolen,
  vorigeWeg,
} from "./baum/speicher.js";
import { baueXlsx } from "./werkzeuge/export.js";
import Winkelzaehlprobe from "./baum/Winkelzaehlprobe.jsx";
import Einzelbaeume from "./baum/Einzelbaeume.jsx";
import Formzahlen from "./baum/Formzahlen.jsx";
import KoordinatenKopieren from "./komponenten/KoordinatenKopieren.jsx";
import { baueGeoJsonMessung, geoDateiname } from "./baum/geo.js";
import { useT, artName } from "./sprache.js";
import { weitergeben as weitergebenDatei } from "./werkzeuge/export.js";
import { ortung } from "./werkzeuge/gps.js";

/* Rahmen der Baummessung mit zwei Verfahren:

   Winkelzaehlprobe - am Standpunkt zaehlen, keine Flaeche noetig (das
   uebliche Vorgehen im Bestand), und Einzelbaeume - jeder Baum mit BHD und
   Hoehe auf einer abgesteckten Flaeche.

   Ort und Formzahlen gelten fuer den Bestand und werden deshalb von beiden
   Verfahren geteilt. */
export default function Baummessung() {
  const t = useT();
  const [stand, setStand] = useState(leererStand);
  const [geladen, setGeladen] = useState(false);
  const [hinweis, setHinweis] = useState("");
  const [formzahlenOffen, setFormzahlenOffen] = useState(false);
  const [einrichtenOffen, setEinrichtenOffen] = useState(true);
  const [mehrOffen, setMehrOffen] = useState(false);
  /* Umbenennen des Bestandes.

     Gemeldet: "wenn man den Namen vom Feld ändert, stehen immer noch die
     gleichen Daten drin." Genau so war es - der Name war eine blosse
     Beschriftung, die Zahlen des vorigen Bestandes blieben stehen und
     waeren unter dem neuen Namen in der Datei gelandet.

     Jetzt fragt die App beim Umbenennen, ob ein neues Blatt gemeint ist.
     Sie fragt nur, wenn es etwas zu verlieren gibt, und sie leert nichts
     ohne Antwort. ortBeiFokus haelt den Namen fest, mit dem das Feld
     betreten wurde - erst beim Verlassen wird verglichen, nicht bei
     jedem Buchstaben. */
  const [ortBeiFokus, setOrtBeiFokus] = useState(null);
  const [ortFrage, setOrtFrage] = useState(null);
  const [zurueckholbar, setZurueckholbar] = useState(false);
  const [gpsLaeuft, setGpsLaeuft] = useState(false);

  /* Hoehe der festen Leiste unten, gemessen statt geraten. Geraten war sie
     zu niedrig (96 statt 132 px), und dann lag der letzte Knopf der Seite
     unter der Leiste - antippen ging nicht mehr. Mit der Zeile zum
     Dateiformat ist die Leiste zweizeilig geworden, und sie kann noch
     wachsen; gemessen haelt das auch dann. */
  const leisteRef = useRef(null);
  const [leisteHoehe, setLeisteHoehe] = useState(132);

  useEffect(() => {
    const geladenerStand = laden();
    setStand(geladenerStand);
    // Wer schon einen Bestand eingetragen hat, faengt beim Messen an.
    setEinrichtenOffen(!geladenerStand.ort?.trim());
    setGeladen(true);
  }, []);

  useEffect(() => {
    if (!geladen) return;
    try {
      speichern(stand);
    } catch {
      setHinweis(t("Speichern fehlgeschlagen"));
    }
  }, [stand, geladen]);

  useEffect(() => {
    const leiste = leisteRef.current;
    if (!leiste || typeof ResizeObserver === "undefined") return;
    const messen = () => setLeisteHoehe(Math.ceil(leiste.getBoundingClientRect().height));
    messen();
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(leiste);
    return () => beobachter.disconnect();
  }, []);

  useEffect(() => {
    if (!hinweis) return;
    const uhr = setTimeout(() => setHinweis(""), 2500);
    return () => clearTimeout(uhr);
  }, [hinweis]);

  /* Die Artenliste gilt fuer beide Verfahren - wie Ort und Formzahlen
     gehoert sie zum Bestand, nicht zum Verfahren. */
  const arten = alleArten(stand.eigeneArten);

  /* Gibt einen Grund zurueck, wenn es nicht geht, sonst nichts. So kann
     das Eingabefeld selbst entscheiden, ob es sich leert. */
  const artHinzu = (name) => {
    if (arten.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
      return t("{art} steht schon in der Liste", { art: name });
    }
    setStand((alt) => ({ ...alt, eigeneArten: [...(alt.eigeneArten ?? []), name] }));
    return "";
  };

  /* Eine eigene Art wieder loeschen - aber nur, solange niemand mit ihr
     gezaehlt hat. Sonst stuenden Zahlen zu einer Art da, die es in der
     Liste nicht mehr gibt. */
  const artBenutzt = (name) =>
    stand.wzp.arten.some((a) => a.name === name) ||
    stand.flaechen.some((f) => f.baeume.some((b) => b.art === name));

  const artWeg = (name) => {
    if (artBenutzt(name)) {
      setHinweis(t("{art} wird gerade benutzt – erst dort entfernen", { art: name }));
      return;
    }
    setStand((alt) => ({
      ...alt,
      eigeneArten: (alt.eigeneArten ?? []).filter((a) => a !== name),
    }));
  };

  const setzeFeld = (feld) => (wert) => setStand((alt) => ({ ...alt, [feld]: wert }));
  const setWzp = (wie) =>
    setStand((alt) => ({ ...alt, wzp: typeof wie === "function" ? wie(alt.wzp) : wie }));
  /* Ein neues Blatt fuer den naechsten Bestand - die alte Aufnahme
     wandert dabei auf den Platz zum Zurueckholen, nicht in den
     Papierkorb. */
  const neuBeginnen = (ort) => {
    vorigeZuruecklegen({ ...stand, ort: ortFrage?.alt ?? stand.ort });
    setStand(neueAufnahme(stand, ort));
    setOrtFrage(null);
    setZurueckholbar(true);
  };

  const vorigeZurueck = () => {
    const alt = vorigeHolen();
    if (!alt) {
      setZurueckholbar(false);
      return;
    }
    setStand(alt);
    vorigeWeg();
    setZurueckholbar(false);
    setHinweis(t("Die vorige Aufnahme steht wieder da"));
  };

  const setFlaechen = (wie) =>
    setStand((alt) => ({ ...alt, flaechen: typeof wie === "function" ? wie(alt.flaechen) : wie }));
  /* Die aktive Flaeche darf nie ins Leere zeigen - auch nicht, wenn die
     letzte entfernt wurde oder ein alter Stand weniger Flaechen hat. */
  const flaecheAktiv = Math.min(stand.flaecheAktiv ?? 0, stand.flaechen.length - 1);
  const setFlaecheAktiv = (i) => setStand((alt) => ({ ...alt, flaecheAktiv: i }));

  /* Standort der Messung - nur auf Antippen. Von selbst zu orten waere hier
     falsch: wer die Formzahlen anschaut oder eine alte Messung noch einmal
     oeffnet, will keine neue Koordinate darueberschreiben. */
  const holeStandort = async () => {
    setGpsLaeuft(true);
    try {
      const { breite, laenge, genauigkeit } = await ortung();
      setStand((alt) => ({ ...alt, lat: breite, lon: laenge, genauigkeit }));
    } catch (fehler) {
      setHinweis(t(fehler.grund === "kein-gps" ? "Kein GPS auf diesem Gerät" : "Standort nicht verfügbar"));
    } finally {
      setGpsLaeuft(false);
    }
  };

  /* Erst der Weg ueber das Teilen-Menue, sonst herunterladen - fuer beide
     Ausgaben derselbe. */
  const weitergeben = async (blob, name, titel, erfolg) => {
    if ((await weitergebenDatei(blob, name, titel)) !== "gespeichert") return;
    setHinweis(erfolg ?? t("{name} gespeichert", { name }));
  };

  /* Die Messung als Punkt fuer ein Kartenprogramm. Ohne Ortung gibt es
     nichts zu zeigen - dann ein Hinweis statt einer leeren Datei. */
  const geodaten = async () => {
    if (stand.lat == null || stand.lon == null) {
      setHinweis(t("Erst den Standort erfassen – ohne Punkt keine Karte"));
      return;
    }

    let auswertung;
    if (stand.modus === "wzp") {
      const erg = wzpAuswerten(stand.wzp.arten, stand.wzp.zaehlfaktor, stand.formzahlen, stand.alter, stand.formzahlStufen);
      if (!erg.jeArt.some((a) => a.anzahl > 0)) {
        setHinweis(t("Noch nichts gezählt"));
        return;
      }
      auswertung = { ...erg, zaehlfaktor: zahl(stand.wzp.zaehlfaktor) || 4 };
    } else {
      const alleBaeume = stand.flaechen.flatMap((f) => f.baeume);
      if (!alleBaeume.length) {
        setHinweis(t("Noch keine Bäume eingetragen"));
        return;
      }
      /* Alle Probeflaechen zusammen: Baeume durch die Summe der
         Flaechen, nicht der Mittelwert der Einzelhochrechnungen. */
      const ges = flaechenGesamt(stand.flaechen);
      const flaeche = ges.flaecheGesamt || 0;
      const gGesamt = alleBaeume.reduce((s, b) => s + grundflaeche(b.bhd), 0);
      const vGesamt = alleBaeume.reduce((s, b) => s + volumen(b.bhd, b.hoehe, b.formzahl), 0);
      auswertung = {
        baeume: alleBaeume,
        flaeche: flaeche || null,
        anzahlFlaechen: stand.flaechen.length,
        gGesamt,
        vGesamt,
        gHa: ges.jeHektar ? ges.jeHektar.grundflaeche : null,
        vHa: ges.jeHektar ? ges.jeHektar.vorrat : null,
        nHa: ges.jeHektar ? ges.jeHektar.staemme : null,
      };
    }

    const geo = baueGeoJsonMessung(stand, auswertung);
    const blob = new Blob([JSON.stringify(geo, null, 2)], { type: "application/geo+json" });
    await weitergeben(blob, geoDateiname(stand), "Baummessung", t("Standort gespeichert"));
  };

  const excelDatei = async () => {
    let zeilen;

    if (stand.modus === "wzp") {
      const erg = wzpAuswerten(stand.wzp.arten, stand.wzp.zaehlfaktor, stand.formzahlen, stand.alter, stand.formzahlStufen);
      const mitZahlen = erg.jeArt.filter((a) => a.anzahl > 0);
      if (!mitZahlen.length) {
        setHinweis(t("Noch nichts gezählt"));
        return;
      }
      /* Die Spalten stehen in der Sprache, die eingestellt ist: Eine
         Datei, die man weiterreicht, nuetzt wenig, wenn die Ueberschriften
         der Empfaenger nicht lesen kann. Die Mastertabelle des Monitorings
         bleibt davon ausgenommen - sie bildet eine vorgegebene Excel-Maske
         nach und muss Spalte fuer Spalte so heissen, wie sie heisst. */
      zeilen = [
        [t("Ort"), t("Alter_Jahre"), t("Verfahren"), t("Zaehlfaktor"), t("Baumart"), t("Anzahl"),
         t("Hoehen_m"), t("Mittelhoehe_m"), t("BHD_cm"), t("Mittelstamm_cm"), t("Formzahl"),
         t("Grundflaeche_m2_ha"), t("Vorrat_fm_ha"), t("Staemme_ha"), t("Volumen_Mittelstamm_m3")],
        ...mitZahlen.map((a) => [
          stand.ort,
          a.alterJahre,
          t("Winkelzaehlprobe"),
          zahl(stand.wzp.zaehlfaktor),
          artName(a.name),
          a.anzahl,
          a.hoehen.join(" "),
          Math.round(mittel(a.hoehen) * 10) / 10,
          (a.durchmesser ?? []).join(" "),
          Math.round(a.dg * 10) / 10,
          a.formzahl,
          Math.round(a.gHa * 10) / 10,
          Math.round(a.vHa * 10) / 10,
          Math.round(a.nHa),
          Math.round(a.vMittelstamm * 1000) / 1000,
        ]),
      ];
    } else {
      if (!stand.flaechen.some((f) => f.baeume.length)) {
        setHinweis(t("Noch keine Bäume eingetragen"));
        return;
      }
      /* Die Flaeche steht als eigene Spalte dabei: Ohne sie liessen sich
         die Zeilen zweier Probeflaechen in der Tabelle nicht mehr
         auseinanderhalten. Sie heisst nach ihrer Nummer, nicht nach dem
         uebersetzten Wort - die Datei soll in beiden Sprachen gleich
         aussehen. */
      zeilen = [
        [t("Ort"), t("Verfahren"), t("Flaeche_Nr"), t("Flaeche_m2"), t("Baumart"), t("BHD_cm"),
         t("Hoehe_m"), t("Formzahl"), t("Grundflaeche_m2"), t("Volumen_m3")],
        ...stand.flaechen.flatMap((f, i) =>
          f.baeume.map((b) => [
            stand.ort,
            t("Einzelbaeume"),
            i + 1,
            zahl(f.groesse),
            artName(b.art),
            zahl(b.bhd),
            zahl(b.hoehe),
            zahl(b.formzahl),
            Math.round(grundflaeche(b.bhd) * 10000) / 10000,
            Math.round(volumen(b.bhd, b.hoehe, b.formzahl) * 1000) / 1000,
          ]),
        ),
      ];
    }

    const name = `${t("Baummessung")}_${stand.ort || t("Aufnahme")}.xlsx`;
    await weitergeben(baueXlsx(zeilen, t("Baummessung")), name, "Baummessung", t("Excel-Datei gespeichert"));
  };

  // 16 px: darunter zoomt iOS beim Antippen in das Feld hinein.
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

  const verfahren = (ziel, text) => (
    <button
      onClick={() => setStand((alt) => ({ ...alt, modus: ziel }))}
      style={{
        flex: 1,
        background: stand.modus === ziel ? farben.surfaceHi : "transparent",
        border: `1px solid ${farben.line}`,
        color: stand.modus === ziel ? farben.text : farben.muted,
        borderRadius: 10,
        padding: "12px 0",
        fontSize: 13,
        fontWeight: stand.modus === ziel ? 700 : 400,
        cursor: "pointer",
      }}
    >
      {text}
    </button>
  );

  return (
    <div
      style={{
        color: farben.text,
        padding: `14px 14px ${leisteHoehe + 16}px`,
        maxWidth: 560,
        margin: "0 auto",
      }}
    >
      {/* Bestand, Alter und Standort einmal je Bestand setzen, danach nur
          noch eine Zeile: Das Zaehlen soll auf dem ersten Bildschirm stehen. */}
      {einrichtenOffen ? (
        <div style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", gap: 12, marginBottom: 14 }}>
        <div style={{ flex: 2 }}>
          <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>{t("ORT / BESTAND")}</div>
          <input
            style={feldStil}
            value={stand.ort}
            onChange={(e) => setzeFeld("ort")(e.target.value)}
            onFocus={() => setOrtBeiFokus(stand.ort)}
            onBlur={() => {
              const vorher = (ortBeiFokus ?? "").trim();
              const jetzt = stand.ort.trim();
              setOrtBeiFokus(null);
              /* Gefragt wird nur bei einer echten Umbenennung mit Daten.
                 Wer den Ort zum ERSTEN Mal eintraegt, benennt die
                 laufende Aufnahme - da gibt es nichts zu fragen. */
              if (!vorher || !jetzt || vorher === jetzt) return;
              if (!hatDaten(stand)) return;
              setOrtFrage({ alt: vorher, neu: jetzt });
            }}
            placeholder={t("Name oder Nummer eintragen")}
            aria-label={t("ORT / BESTAND")}
          />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>{t("ALTER Jahre")}</div>
          <input
            style={feldStil}
            value={stand.alter}
            onChange={(e) => setzeFeld("alter")(e.target.value)}
            inputMode="numeric"
            placeholder={t("Alter in Jahren")}
            aria-label={t("ALTER Jahre")}
          />
        </div>
      </div>

      {/* Standort des Standpunktes bzw. der Flaeche. Oben beim Ort, weil er
          wie der Ort zum Bestand gehoert und nicht zum Verfahren. */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
        <button
          onClick={holeStandort}
          disabled={gpsLaeuft}
          style={{
            background: "transparent",
            border: `1px solid ${farben.line}`,
            color: stand.lat == null ? farben.muted : farben.text,
            borderRadius: 10,
            padding: "11px 12px",
            fontSize: 12,
            cursor: gpsLaeuft ? "default" : "pointer",
          }}
        >
          {gpsLaeuft
            ? "📍 …"
            : stand.lat == null
              ? t("📍 Standort erfassen")
              : `📍 ${stand.lat.toFixed(5)}, ${stand.lon.toFixed(5)}`}
        </button>
        {stand.genauigkeit != null && (
          <span style={{ fontSize: 11, color: farben.muted }}>
            ±{Math.round(stand.genauigkeit)} m
          </span>
        )}
      </div>

      {stand.modus === "wzp" && (
        <div style={{ fontSize: 10, color: farben.muted, marginTop: 2, marginBottom: 12 }}>
          {t(
            "Das Alter gilt für alle Baumarten – bei jeder Baumart lässt es sich einzeln überschreiben.",
          )}
        </div>
      )}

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
              marginTop: 4,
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
            marginBottom: 12,
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          <span style={{ minWidth: 0 }}>
            <span
              style={{
                display: "block",
                fontSize: 14,
                fontWeight: 600,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {stand.ort.trim() || t("Kein Bestand")}
            </span>
            <span style={{ display: "block", fontSize: 12, color: farben.muted }}>
              {stand.alter ? t("{n} Jahre", { n: stand.alter }) : t("Alter offen")} ·{" "}
              {stand.lat != null ? t("📍 erfasst") : t("ohne Standort")}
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

      {/* Die Frage beim Umbenennen. Sie steht da, wo sie entsteht - unter
          dem Feld -, nennt beide Namen und leert nichts von selbst. */}
      {ortFrage && (
        <div
          style={{
            border: `1px solid ${farben.unverb}`,
            borderRadius: 12,
            padding: "12px 14px",
            marginBottom: 14,
          }}
        >
          <div style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 10 }}>
            {t("Neue Aufnahme für „{neu}“ beginnen? Die Zahlen von „{alt}“ gehören zum alten Bestand.", {
              neu: ortFrage.neu,
              alt: ortFrage.alt,
            })}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button
              onClick={() => neuBeginnen(ortFrage.neu)}
              style={{
                flex: 1,
                background: farben.unverb,
                border: "none",
                color: farben.bg,
                borderRadius: 10,
                padding: "12px 0",
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {t("Neu beginnen")}
            </button>
            <button
              onClick={() => setOrtFrage(null)}
              style={{
                flex: 1,
                background: "transparent",
                border: `1px solid ${farben.line}`,
                color: farben.text,
                borderRadius: 10,
                padding: "12px 0",
                fontSize: 14,
                cursor: "pointer",
              }}
            >
              {t("Nur umbenennen")}
            </button>
          </div>
        </div>
      )}

      {/* Nach dem Leeren: ein Weg zurueck. Ohne ihn waere "Neu beginnen"
          ein Tipp, der eine ganze Aufnahme kostet. */}
      {zurueckholbar && !ortFrage && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: farben.surface,
            borderRadius: 12,
            padding: "10px 12px",
            marginBottom: 14,
          }}
        >
          <div style={{ flex: 1, fontSize: 12, color: farben.muted, lineHeight: 1.4 }}>
            {t("Neue Aufnahme. Die vorige liegt bereit.")}
          </div>
          <button
            onClick={vorigeZurueck}
            style={{
              background: "transparent",
              border: `1px solid ${farben.line}`,
              color: farben.text,
              borderRadius: 10,
              padding: "10px 12px",
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {t("Zurückholen")}
          </button>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        {verfahren("wzp", t("Winkelzählprobe"))}
        {verfahren("einzel", t("Einzelbäume"))}
      </div>

      {stand.modus === "wzp" ? (
        <Winkelzaehlprobe
          arten={arten}
          onArtHinzu={artHinzu}
          alter={stand.alter}
          wzp={stand.wzp}
          setWzp={setWzp}
          formzahlen={stand.formzahlen}
          formzahlStufen={stand.formzahlStufen}
          setHinweis={setHinweis}
        />
      ) : (
        <Einzelbaeume
          arten={arten}
          onArtHinzu={artHinzu}
          flaechen={stand.flaechen}
          setFlaechen={setFlaechen}
          aktiv={flaecheAktiv}
          setAktiv={setFlaecheAktiv}
          formzahlen={stand.formzahlen}
          formzahlStufen={stand.formzahlStufen}
          setHinweis={setHinweis}
        />
      )}


      {/* „Mehr“ liegt ueber der Seite, damit Oeffnen nichts verschiebt. */}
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
            <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6, margin: "4px 0 6px" }}>
              {t("SPEICHERN")}
            </div>
            <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
          <button
                onClick={excelDatei}
                style={{
                  flex: 1,
                  background: "none",
                  border: `1px solid ${farben.line}`,
                  color: farben.text,
                  borderRadius: 12,
                  padding: "12px 0",
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                {t("Excel")}
              </button>
              <button
                onClick={geodaten}
                style={{
                  flex: 1,
                  background: "none",
                  border: `1px solid ${farben.line}`,
                  color: farben.text,
                  borderRadius: 12,
                  padding: "12px 0",
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                {t("Geodaten")}
                <div style={{ fontSize: 10, opacity: 0.6, marginTop: 1 }}>GeoJSON</div>
              </button>
            </div>
            {stand.modus === "wzp" && (
              <div style={{ fontSize: 12, color: farben.muted, lineHeight: 1.5, marginBottom: 14 }}>
                {t(
                  "Am Standpunkt einmal im Kreis drehen und jeden Baum zählen, der in Brusthöhe breiter erscheint als der Spalt am Zählstab. Grundfläche je Hektar = gezählte Bäume × Zählfaktor; der Vorrat ergibt sich daraus mit der mittleren Höhe und der Formzahl. Trägt man auch Durchmesser ein, kommt der Mittelstamm dazu und daraus die Stammzahl je Hektar.",
                )}
              </div>
            )}
            {stand.lat != null && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6, marginBottom: 2 }}>
                  {t("STANDORT")}
                </div>
                <KoordinatenKopieren breite={stand.lat} laenge={stand.lon} />
              </div>
            )}
      <button
        onClick={() => setFormzahlenOffen(!formzahlenOffen)}
        style={{
          width: "100%",
          background: "transparent",
          border: `1px solid ${farben.line}`,
          color: farben.muted,
          borderRadius: 10,
          padding: "11px 0",
          fontSize: 13,
          marginTop: 4,
          cursor: "pointer",
        }}
      >
        {formzahlenOffen ? t("Formzahlen ausblenden") : t("Formzahlen anpassen")}
      </button>

      {formzahlenOffen && (
        <Formzahlen
          arten={arten}
          onArtWeg={artWeg}
          formzahlen={stand.formzahlen}
          setFormzahlen={(wie) =>
            setStand((alt) => ({
              ...alt,
              formzahlen: typeof wie === "function" ? wie(alt.formzahlen) : wie,
            }))
          }
          stufen={stand.formzahlStufen}
          setStufen={(wie) =>
            setStand((alt) => ({
              ...alt,
              formzahlStufen: typeof wie === "function" ? wie(alt.formzahlStufen) : wie,
            }))
          }
        />
      )}

        <div style={{ fontSize: 10, color: farben.muted, marginTop: 14, lineHeight: 1.5 }}>
          {t(
            "Geodaten: eine GeoJSON-Datei (.geojson) mit dem Standpunkt und den Ergebnissen – zum Öffnen in QGIS, OsmAnd, Organic Maps oder einem anderen Kartenprogramm.",
          )}
        </div>          </div>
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
          // Platz fuer die Gestenleiste des Geraets, siehe Verjuengung.jsx.
          padding: "8px 14px calc(8px + env(safe-area-inset-bottom, 0px))",
          maxWidth: 560,
          margin: "0 auto",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {/* Links nur eine Statuszeile: Rueckmeldungen wie „gespeichert“
              oder „kopiert“. Zwei Zeilen fest reserviert, damit die Leiste
              beim Wechsel gleich hoch bleibt. Speichern steht unter „Mehr“. */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 30,
              display: "flex",
              alignItems: "center",
              fontSize: 11,
              lineHeight: 1.35,
              color: farben.muted,
            }}
          >
            {hinweis || t("Alles auf diesem Handy gespeichert")}
          </div>
          <button
            onClick={() => setMehrOffen(true)}
            style={{
              flex: "0 0 auto",
              background: "none",
              border: `1px solid ${farben.line}`,
              color: farben.text,
              borderRadius: 12,
              padding: "12px 16px",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            {t("Mehr")} ▴
          </button>
        </div>
      </div>
    </div>
  );
}
