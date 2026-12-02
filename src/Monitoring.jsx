import { useState, useEffect } from "react";
import { farben } from "./konfiguration.js";
import { baueXlsx } from "./werkzeuge/export.js";
import Kopf from "./monitoring/Kopf.jsx";
import Pflanzen from "./monitoring/Pflanzen.jsx";
import Auswertung from "./monitoring/Auswertung.jsx";
import { laden, speichern, neuerPunkt, naechsteNummer, VORLAGE_FELDER } from "./monitoring/speicher.js";
import { masterZeilen, baueCsv, baueGeoJson } from "./monitoring/export.js";
import { sollpunkteLesen } from "./monitoring/einlesen.js";
import { useT, t } from "./sprache.js";
import { weitergeben as weitergebenDatei } from "./werkzeuge/export.js";

/* Verjuengungszustandsmonitoring - die Aufnahmemaske der Landesforst
   Brandenburg als App.

   In der Excel-Fassung ist eine Datei ein Aufnahmepunkt. Hier liegen alle
   Punkte einer Untersuchungsflaeche nebeneinander: oben die Punktleiste,
   darunter derselbe Bogen wie in der Datei - Kopf, Pflanzen, Auswertung.
   Ein abgeschlossener Punkt wird gruen. */

/* Die Reiter stehen als Textfunktion da, damit pruefungen/sprache.mjs sie
   findet: Die Pruefung liest nur woertliche t()-Aufrufe aus dem Quelltext,
   und ein t(variable) waere ihr entgangen - genau so sind "Kopf" und
   "Auswertung" beim ersten Mal deutsch stehengeblieben. */
const REITER = [
  { id: "Kopf", text: () => t("Kopf") },
  { id: "Pflanzen", text: () => t("Pflanzen") },
  { id: "Auswertung", text: () => t("Auswertung") },
];

export default function Monitoring() {
  const t = useT();
  const [stand, setStand] = useState(null);
  const [reiter, setReiter] = useState("Kopf");
  const [hinweis, setHinweis] = useState("");
  const [mehrOffen, setMehrOffen] = useState(false);

  useEffect(() => {
    setStand(laden());
  }, []);

  useEffect(() => {
    if (stand) speichern(stand);
  }, [stand]);

  useEffect(() => {
    if (!hinweis) return;
    const uhr = setTimeout(() => setHinweis(""), 2600);
    return () => clearTimeout(uhr);
  }, [hinweis]);

  if (!stand) return null;

  const punkt = stand.punkte[stand.aktiv];

  /* Aenderungen am aktiven Punkt. Die Angaben, die fuer den ganzen Bestand
     gelten, wandern zugleich in die Vorlage: der naechste Punkt startet
     damit, die bereits aufgenommenen bleiben unberuehrt. */
  const aendere = (wie) =>
    setStand((alt) => {
      const punkte = alt.punkte.map((p, i) => (i === alt.aktiv ? wie(p) : p));
      const aktiv = punkte[alt.aktiv];
      const vorlage = { ...alt.vorlage };
      for (const feld of VORLAGE_FELDER) vorlage[feld] = structuredClone(aktiv[feld]);
      return { ...alt, punkte, vorlage };
    });

  /* Sollpunkte aus dem Geoprogramm uebernehmen.

     Ein Punkt, dessen Nummer es schon gibt, bekommt nur die Soll-Lage
     dazu - bereits aufgenommene Daten bleiben unberuehrt. Alles andere
     waere im Gelaende ein Datenverlust mit einem einzigen Fehlgriff. */
  const sollpunkteLaden = async (datei) => {
    if (!datei) return;
    let text;
    try {
      text = await datei.text();
    } catch {
      setHinweis(t("Datei nicht lesbar"));
      return;
    }

    const { punkte, format, grund } = sollpunkteLesen(text);
    if (!punkte.length) {
      setHinweis(grund);
      return;
    }

    setStand((alt) => {
      const vorhanden = new Map(alt.punkte.map((p, i) => [Number(p.nr), i]));
      const neue = [...alt.punkte];
      let ergaenzt = 0;

      for (const s of punkte) {
        const i = vorhanden.get(Number(s.nr));
        if (i != null) {
          neue[i] = { ...neue[i], sollLat: s.breite, sollLon: s.laenge };
          ergaenzt += 1;
        } else {
          neue.push({
            ...neuerPunkt(s.nr, alt.vorlage),
            sollLat: s.breite,
            sollLon: s.laenge,
          });
        }
      }

      /* Ein unberuehrter Startpunkt ohne Soll-Lage waere nach dem Einlesen
         nur noch im Weg. */
      const bereinigt = neue.filter(
        (p) =>
          p.sollLat != null ||
          p.lat != null ||
          p.pflanzen.length > 0 ||
          p.abgeschlossen,
      );
      const liste = (bereinigt.length ? bereinigt : neue).sort(
        (a, b) => Number(a.nr) - Number(b.nr),
      );

      setHinweis(
        t("{n} Sollpunkte aus {format} übernommen", { n: punkte.length, format }) +
          (ergaenzt ? t(" ({n} vorhandenen ergänzt)", { n: ergaenzt }) : ""),
      );
      return { ...alt, punkte: liste, aktiv: 0 };
    });
  };

  const punktHinzu = () =>
    setStand((alt) => ({
      ...alt,
      punkte: [...alt.punkte, neuerPunkt(naechsteNummer(alt.punkte), alt.vorlage)],
      aktiv: alt.punkte.length,
    }));

  const punktWeg = () => {
    if (punkt.pflanzen.length || punkt.lat != null) {
      setHinweis(t("Punkt enthält Daten – erst Pflanzen löschen"));
      return;
    }
    if (stand.punkte.length === 1) {
      setHinweis(t("Der letzte Punkt bleibt stehen"));
      return;
    }
    setStand((alt) => {
      const punkte = alt.punkte.filter((_, i) => i !== alt.aktiv);
      return { ...alt, punkte, aktiv: Math.min(alt.aktiv, punkte.length - 1) };
    });
  };

  /* Ausgabe: erst der Weg ueber das Teilen-Menue des Geraets - damit landet
     die Datei direkt in Excel, Mail oder der Wolke. Klappt das nicht, wird
     sie schlicht heruntergeladen. */
  const ausgeben = async (blob, name, titel) => {
    if ((await weitergebenDatei(blob, name, titel)) !== "gespeichert") return;
    setHinweis(t("{name} gespeichert", { name }));
  };

  const dateiname = (endung) =>
    `Monitoring_${(punkt.gebiet || "Aufnahme").replace(/[^\wäöüÄÖÜß -]/g, "")}.${endung}`;

  const excel = () =>
    ausgeben(baueXlsx(masterZeilen(stand.punkte), "Mastertabelle"), dateiname("xlsx"), "Monitoring");

  const csv = () =>
    ausgeben(
      new Blob([baueCsv(masterZeilen(stand.punkte))], { type: "text/csv;charset=utf-8" }),
      dateiname("csv"),
      "Monitoring",
    );

  const geo = () => {
    const mitOrt = stand.punkte.filter((p) => p.lat != null || p.sollLat != null);
    if (!mitOrt.length) {
      setHinweis(t("Noch kein Punkt hat eine Koordinate"));
      return;
    }
    ausgeben(
      new Blob([baueGeoJson(stand.punkte)], { type: "application/geo+json" }),
      dateiname("geojson"),
      "Monitoringpunkte",
    );
  };

  const knopf = {
    flex: 1,
    minWidth: 0,
    background: "transparent",
    border: `1px solid ${farben.line}`,
    color: farben.text,
    borderRadius: 10,
    padding: "12px 0",
    fontSize: 13,
    cursor: "pointer",
  };

  const fertigZahl = stand.punkte.filter((p) => p.abgeschlossen).length;

  return (
    <div style={{ maxWidth: 560, margin: "0 auto", padding: "14px 14px 96px" }}>
      {/* Punkte in einer Zeile, bei vielen seitlich wischen. Abgeschlossene
          tragen einen Haken, der aktive ist gefuellt. */}
      <div
        style={{
          display: "flex",
          gap: 6,
          overflowX: "auto",
          whiteSpace: "nowrap",
          scrollbarWidth: "none",
          overscrollBehaviorX: "contain",
          paddingBottom: 2,
          marginBottom: 4,
        }}
      >
        {stand.punkte.map((p, i) => {
          const aktiv = i === stand.aktiv;
          const fertig = p.abgeschlossen;
          return (
            <button
              key={p.nr}
              onClick={() => setStand((alt) => ({ ...alt, aktiv: i }))}
              aria-label={t("Punkt {nr}", { nr: p.nr })}
              aria-pressed={aktiv}
              style={{
                flex: "0 0 auto",
                background: aktiv ? farben.unverb : "transparent",
                border: `1px solid ${aktiv || fertig ? farben.unverb : farben.line}`,
                color: aktiv ? farben.bg : fertig ? farben.unverb : farben.muted,
                borderRadius: 999,
                padding: "9px 13px",
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
              }}
            >
              {aktiv ? `${t("Punkt")} ${p.nr}` : p.nr}
              {fertig ? " ✓" : ""}
              {p.verlegt && !fertig ? " ↷" : ""}
            </button>
          );
        })}
        <button
          onClick={punktHinzu}
          aria-label={t("Neuer Punkt")}
          style={{
            flex: "0 0 auto",
            background: "transparent",
            border: `1px dashed ${farben.line}`,
            color: farben.muted,
            borderRadius: 999,
            padding: "9px 14px",
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          +
        </button>
      </div>
      <div style={{ fontSize: 11, color: farben.muted, marginBottom: 12 }}>
        {t("{fertig} von {alle} Punkten abgeschlossen", { fertig: fertigZahl, alle: stand.punkte.length })}
        {punkt.verlegt ? ` · ${t("(verlegt)")}` : ""}
      </div>

      {/* Reiter. Bei „Pflanzen“ steht die Zahl gleich dabei. */}
      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {REITER.map((r) => (
          <button
            key={r.id}
            onClick={() => setReiter(r.id)}
            aria-pressed={reiter === r.id}
            style={{
              flex: 1,
              minWidth: 0,
              background: reiter === r.id ? farben.surfaceHi : "transparent",
              border: `1px solid ${reiter === r.id ? farben.surfaceHi : farben.line}`,
              color: reiter === r.id ? farben.text : farben.muted,
              borderRadius: 10,
              padding: "10px 0",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {r.text()}
            {r.id === "Pflanzen" ? ` · ${punkt.pflanzen.length}` : ""}
          </button>
        ))}
      </div>

      {reiter === "Kopf" && (
        <Kopf key={punkt.nr} punkt={punkt} aendere={aendere} setHinweis={setHinweis} />
      )}
      {reiter === "Pflanzen" && (
        <Pflanzen punkt={punkt} aendere={aendere} setHinweis={setHinweis} />
      )}
      {reiter === "Auswertung" && <Auswertung punkt={punkt} aendere={aendere} />}

      {/* „Mehr“: Seltenes, liegt ueber der Seite statt in ihr. */}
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
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={excel} style={knopf}>
                {t("Excel")}
              </button>
              <button onClick={csv} style={knopf}>
                {t("CSV")}
              </button>
              <button onClick={geo} style={knopf}>
                {t("Geodaten")}
              </button>
            </div>
            <div style={{ fontSize: 11, color: farben.muted, marginTop: 8, marginBottom: 16, lineHeight: 1.5 }}>
              {t(
                "Excel und CSV enthalten alle Punkte in den Spalten der Mastertabelle, eine Zeile je Pflanze. Die Geodaten-Datei (GeoJSON) enthält die Aufnahmepunkte mit Ist- und Soll-Lage für die Wiederholungsaufnahme.",
              )}
            </div>

            <label
              style={{
                display: "block",
                textAlign: "center",
                background: "transparent",
                border: `1px dashed ${farben.line}`,
                color: farben.text,
                borderRadius: 10,
                padding: "12px 0",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              {t("Sollpunkte aus dem Geoprogramm laden")}
              <input
                type="file"
                accept=".geojson,.json,.csv,.txt,.gpx,.kml,application/geo+json,text/csv,application/gpx+xml"
                onChange={(e) => {
                  sollpunkteLaden(e.target.files?.[0]);
                  // Damit dieselbe Datei erneut gewaehlt werden kann.
                  e.target.value = "";
                  setMehrOffen(false);
                }}
                style={{ display: "none" }}
              />
            </label>
            <div style={{ fontSize: 11, color: farben.muted, marginTop: 6, marginBottom: 16, lineHeight: 1.5 }}>
              {t(
                "GeoJSON, CSV (Rechts-/Hochwert oder Länge/Breite), GPX oder KML. Das Format und das Bezugssystem erkennt die App selbst.",
              )}
            </div>

            <button
              onClick={() => {
                punktWeg();
                setMehrOffen(false);
              }}
              style={{
                width: "100%",
                background: "transparent",
                border: `1px solid ${farben.line}`,
                color: farben.verb,
                borderRadius: 10,
                padding: "12px 0",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              {t("Diesen Punkt löschen")}
            </button>
          </div>
        </div>
      )}

      {/* Untere Leiste wie in den anderen Bereichen: links Rueckmeldungen,
          rechts „Mehr“. Feste Hoehe, damit beim Wechsel nichts springt. */}
      <div
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 10,
          background: farben.surface,
          borderTop: `1px solid ${farben.line}`,
          padding: "8px 14px calc(8px + env(safe-area-inset-bottom, 0px))",
          maxWidth: 560,
          margin: "0 auto",
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <div
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 30,
            display: "flex",
            alignItems: "center",
            fontSize: 11,
            lineHeight: 1.35,
            color: hinweis ? farben.text : farben.muted,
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
            padding: "12px 18px",
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          {t("Mehr")} ▴
        </button>
      </div>
    </div>
  );
}
