/* Excel-Datei zur Auswertung ueber alle Personen.

   Die Ansicht zeigt drei verschiedene Dinge - die zusammengefasste
   Auswertung, die Einzelzaehlungen und die abgelaufenen Probekreise. In eine
   einzige Tabelle gehoeren die nicht: sie haben verschiedene Zeilenarten.
   Deshalb bekommt jedes sein eigenes Blatt.

   Zuerst kommen die Zaehlungen, denn nur dort steht, aus welchem Probekreis
   eine Zahl stammt. Die Auswertung fasst ueber alle Kreise zusammen und
   kann den Probekreis gar nicht nennen - stand sie vorn, sah die Datei aus,
   als fehle die Angabe. */

import { baueXlsxMehrblatt } from "./werkzeuge/export.js";
import { t, artName } from "./sprache.js";
import { nachUtm33 } from "./werkzeuge/geo.js";
import { utmPaar, gradPaar } from "./werkzeuge/geo.js";
import { normDatum } from "./datum.js";

const rund = (wert, stellen) => {
  const n = Number(wert);
  if (!Number.isFinite(n)) return "";
  const faktor = 10 ** stellen;
  return Math.round(n * faktor) / faktor;
};

/* Ein Probekreis ist durch Person, Abteilung, Tag und Kreisnummer bestimmt.
   Die Koordinate steht in der Datenbank an jeder Zeile des Kreises - sie
   wird hier einmal je Kreis herausgezogen, statt sie zu wiederholen. */
export function probekreise(zeilen) {
  const kreise = new Map();

  for (const z of zeilen) {
    const schluessel = `${z.trupp}|${z.abteilung ?? ""}|${z.aufnahmedatum ?? ""}|${z.kreis}`;
    if (!kreise.has(schluessel)) {
      kreise.set(schluessel, {
        trupp: z.trupp,
        abteilung: z.abteilung ?? "",
        datum: z.aufnahmedatum ?? "",
        kreis: z.kreis,
        flaeche: Number(z.kreisflaeche) || null,
        lat: null,
        lon: null,
        genauigkeit: null,
        baumarten: 0,
        verbissen: 0,
        unverbissen: 0,
        // Ohne Verbissansprache gezaehlt: nur in gesamt, nicht im Verbiss-Anteil.
        ohneVerbiss: 0,
      });
    }
    const k = kreise.get(schluessel);
    k.baumarten += 1;
    if (z.ohne_verbiss) {
      k.ohneVerbiss += (Number(z.verbissen) || 0) + (Number(z.unverbissen) || 0);
    } else {
      k.verbissen += Number(z.verbissen) || 0;
      k.unverbissen += Number(z.unverbissen) || 0;
    }
    // Die erste vorhandene Koordinate gilt; leere Zeilen ueberschreiben nichts.
    if (k.lat == null && z.lat != null && z.lon != null) {
      k.lat = Number(z.lat);
      k.lon = Number(z.lon);
      k.genauigkeit = z.genauigkeit_m == null ? null : Number(z.genauigkeit_m);
    }
  }

  return [...kreise.values()].sort(
    (a, b) =>
      String(a.datum).localeCompare(String(b.datum)) ||
      String(a.trupp).localeCompare(String(b.trupp)) ||
      a.kreis - b.kreis,
  );
}

/* Was in die Datei gehoert: nur der eine Aufnahmetag in der einen
   Abteilung.

   Die Ansicht kann mehr zeigen - ohne gesetztes Datum holt sie alle Tage
   der Abteilung, damit man sich einen Ueberblick verschaffen kann. Fuer
   eine Datei, die weitergegeben und ausgewertet wird, ist das aber falsch:
   dort stuenden Zahlen verschiedener Tage untereinander, ohne dass es beim
   Weiterrechnen jemandem auffiele.

   Ohne Datum gibt es keinen "gleichen Tag" - dann wird nichts ausgegeben,
   sondern nachgefragt. */
export function eingegrenzt(auswertung, zeilen, kopf) {
  const abteilung = (kopf?.abteilung ?? "").trim();
  const datum = normDatum((kopf?.datum ?? "").trim());
  if (!datum) return { datum: null, abteilung, auswertung: [], zeilen: [], weggelassen: 0 };

  const passt = (z) =>
    z.aufnahmedatum === datum && (z.abteilung ?? "") === abteilung;

  const gefiltert = zeilen.filter(passt);
  return {
    datum,
    abteilung,
    auswertung: auswertung.filter(passt),
    zeilen: gefiltert,
    weggelassen: zeilen.length - gefiltert.length,
  };
}

export function baueErgebnisDatei(auswertung, zeilen, kopf) {
  const blattAuswertung = [
    [t("Abteilung"), t("Datum"), t("Baumart"), t("verbissen"), t("unverbissen"), t("gesamt"),
     t("Verbiss_Prozent"), t("Kreise_gesamt"), t("Stueck_je_ha")],
    ...auswertung.map((a) => [
      a.abteilung ?? "",
      a.aufnahmedatum ?? "",
      artName(a.baumart),
      a.verbiss_prozent == null ? "" : Number(a.verbissen) || 0,
      a.verbiss_prozent == null ? "" : Number(a.unverbissen) || 0,
      Number(a.gesamt) || 0,
      a.verbiss_prozent == null ? "" : rund(a.verbiss_prozent, 1),
      Number(a.kreise_gesamt) || "",
      Number(a.stueck_je_ha) || "",
    ]),
  ];

  /* Je Probekreis und Baumart eine Zeile - die Ebene, auf der im Gelaende
     gezaehlt wird. Summe und Verbissanteil stehen gleich daneben, damit man
     einen auffaelligen Kreis findet, ohne selbst zu rechnen. */
  const blattZaehlungen = [
    [t("Person"), t("Abteilung"), t("Datum"), t("Probekreis"), t("Kreisflaeche_m2"), t("Baumart"),
     t("verbissen"), t("unverbissen"), t("gesamt"), t("Verbiss_Prozent"),
     t("Breite"), t("Laenge"), t("Genauigkeit_m"), t("X_UTM33"), t("Y_UTM33"), t("UTM_33N"), t("Grad")],
    ...zeilen.map((z) => {
      const utm = z.lat != null && z.lon != null ? nachUtm33(Number(z.lat), Number(z.lon)) : null;
      const verbissen = Number(z.verbissen) || 0;
      const unverbissen = Number(z.unverbissen) || 0;
      const gesamt = verbissen + unverbissen;
      const ohne = Boolean(z.ohne_verbiss);
      return [
        z.trupp ?? "",
        z.abteilung ?? "",
        z.aufnahmedatum ?? "",
        z.kreis,
        Number(z.kreisflaeche) || "",
        artName(z.baumart),
        ohne ? "" : verbissen,
        ohne ? "" : unverbissen,
        gesamt,
        !ohne && gesamt > 0 ? rund((verbissen / gesamt) * 100, 1) : "",
        z.lat == null ? "" : rund(z.lat, 7),
        z.lon == null ? "" : rund(z.lon, 7),
        z.genauigkeit_m == null ? "" : rund(z.genauigkeit_m, 1),
        utm ? utm.x : "",
        utm ? utm.y : "",
        utmPaar(z.lat, z.lon),
        gradPaar(z.lat, z.lon),
      ];
    }),
  ];

  const blattKreise = [
    [t("Person"), t("Abteilung"), t("Datum"), t("Probekreis"), t("Kreisflaeche_m2"), t("Baumarten"),
     t("verbissen"), t("unverbissen"), t("gesamt"), t("Verbiss_Prozent"),
     t("Breite"), t("Laenge"), t("Genauigkeit_m"), t("X_UTM33"), t("Y_UTM33"), t("UTM_33N"), t("Grad"),
     t("Karte")],
    ...probekreise(zeilen).map((k) => {
      const utm = k.lat != null ? nachUtm33(k.lat, k.lon) : null;
      return [
        k.trupp,
        k.abteilung,
        k.datum,
        k.kreis,
        k.flaeche ?? "",
        k.baumarten,
        k.verbissen + k.unverbissen > 0 ? k.verbissen : "",
        k.verbissen + k.unverbissen > 0 ? k.unverbissen : "",
        k.verbissen + k.unverbissen + k.ohneVerbiss,
        k.verbissen + k.unverbissen > 0
          ? rund((k.verbissen / (k.verbissen + k.unverbissen)) * 100, 1)
          : "",
        k.lat == null ? "" : rund(k.lat, 7),
        k.lon == null ? "" : rund(k.lon, 7),
        k.genauigkeit == null ? "" : rund(k.genauigkeit, 1),
        utm ? utm.x : "",
        utm ? utm.y : "",
        utmPaar(k.lat, k.lon),
        gradPaar(k.lat, k.lon),
        // Antippbar in Excel: fuehrt direkt auf den Punkt in der Karte.
        k.lat == null ? "" : `https://www.google.com/maps?q=${rund(k.lat, 7)},${rund(k.lon, 7)}`,
      ];
    }),
  ];

  return baueXlsxMehrblatt([
    { name: t("Zählungen"), zeilen: blattZaehlungen },
    { name: t("Probekreise"), zeilen: blattKreise },
    { name: t("Auswertung"), zeilen: blattAuswertung },
  ]);
}

export const ergebnisDateiname = (kopf) => {
  const teil = (kopf?.abteilung || "").trim().replace(/[^\wäöüÄÖÜß -]/g, "") || "Aufnahme";
  const datum = (kopf?.datum || "").trim();
  return `${t("Zählung")}_${teil}${datum ? "_" + datum : ""}.xlsx`;
};

/* Die Probekreise als GeoJSON.

   Gedacht zum Weiterreichen an ein richtiges Kartenprogramm - QGIS, das
   Geoprogramm der Landesforst, OsmAnd oder Organic Maps auf dem Handy. Dort
   gibt es Luftbild, Abteilungsgrenzen und Offline-Karten; eine eingebaute
   Kachelkarte koennte das nie einholen.

   GeoJSON verlangt WGS84 und die Reihenfolge Laenge, Breite - die haeufigste
   Fehlerquelle beim Selberbauen, deshalb steht es hier ausdruecklich. Die
   UTM-Werte stehen zusaetzlich in den Eigenschaften, weil in den Masken der
   Landesforst damit gearbeitet wird; als Geometrie taugen sie nicht.

   Kreise ohne Ortung fallen weg - ein Punkt ohne Koordinate ist in einer
   Karte nichts. Wie viele es waren, meldet die Oberflaeche. */
export function baueGeoJsonKreise(kreise) {
  const merkmale = kreise
    .filter((k) => k.lat != null && k.lon != null)
    .map((k) => {
      const gesamt = k.verbissen + k.unverbissen + k.ohneVerbiss;
      const angesprochen = k.verbissen + k.unverbissen;
      const utm = nachUtm33(k.lat, k.lon);
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [k.lon, k.lat] },
        properties: {
          person: k.trupp,
          abteilung: k.abteilung || null,
          datum: k.datum || null,
          probekreis: k.kreis,
          kreisflaeche_m2: k.flaeche,
          baumarten: k.baumarten,
          verbissen: k.verbissen,
          unverbissen: k.unverbissen,
          gesamt,
          verbiss_prozent: angesprochen ? Math.round((k.verbissen / angesprochen) * 1000) / 10 : null,
          stueck_je_ha: k.flaeche ? Math.round((gesamt * 10000) / k.flaeche) : null,
          genauigkeit_m: k.genauigkeit,
          x_utm33: utm ? Math.round(utm.x * 100) / 100 : null,
          y_utm33: utm ? Math.round(utm.y * 100) / 100 : null,
        },
      };
    });

  return {
    type: "FeatureCollection",
    // Ohne crs-Angabe gilt WGS84 - so will es der Standard seit RFC 7946.
    features: merkmale,
  };
}

export const geoDateiname = (kopf) => {
  const teil = (kopf?.abteilung || "").trim().replace(/[^\wäöüÄÖÜß -]/g, "") || "Aufnahme";
  const datum = (kopf?.datum || "").trim();
  return `Verjuengung_${teil}${datum ? "_" + datum : ""}.geojson`;
};
