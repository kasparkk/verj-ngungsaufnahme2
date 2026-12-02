import { utmPaar, gradPaar } from "./werkzeuge/geo.js";
import { t, artName } from "./sprache.js";

/* Baut die Aufnahme als Tabelle: eine Zeile je Probekreis, je Baumart zwei
   Spalten (verbissen / unverbissen). Kreise ohne jede Zahl bleiben weg. */

// Zeilen als Arrays - Zahlen bleiben Zahlen, damit Excel damit rechnen kann.
// Rueckgabe null heisst: noch nichts gezaehlt.
export function baueZeilen(kopf, arten, kreise, mitVerbiss = true) {
  /* Ueberschriften in der eingestellten Sprache - die Datei geht aus der
     App heraus und wird von jemandem gelesen, nicht von der App. Die
     Zahlen darunter bleiben Zahlen. */
  const kopfzeile = [
    t("Person"),
    t("Abteilung"),
    t("Datum"),
    t("Kreisflaeche_m2"),
    t("Kreis"),
    t("Lat"),
    t("Lon"),
    t("Genauigkeit_m"),
    t("UTM_33N"),
    t("Grad"),
  ];
  // Ohne Verbissansprache eine Spalte je Art statt zwei.
  arten.forEach((art) =>
    mitVerbiss
      ? kopfzeile.push(`${artName(art.name)} ${t("verbissen")}`, `${artName(art.name)} ${t("unverbissen")}`)
      : kopfzeile.push(`${artName(art.name)} ${t("gezählt")}`),
  );

  const zeilen = [kopfzeile];

  kreise.forEach((kreis) => {
    const hatWerte = arten.some((art) => {
      const zahl = kreis.counts[art.id] || { v: 0, u: 0 };
      return zahl.v || zahl.u;
    });
    if (!hatWerte) return;

    const zeile = [
      kopf.trupp,
      kopf.abteilung,
      kopf.datum,
      Number(String(kopf.radius).replace(",", ".")) || 100,
      kreis.nr,
      kreis.lat ?? "",
      kreis.lon ?? "",
      kreis.acc != null ? Math.round(kreis.acc) : "",
      utmPaar(kreis.lat, kreis.lon),
      gradPaar(kreis.lat, kreis.lon),
    ];
    arten.forEach((art) => {
      const zahl = kreis.counts[art.id] || { v: 0, u: 0 };
      if (mitVerbiss) zeile.push(zahl.v || 0, zahl.u || 0);
      else zeile.push((zahl.v || 0) + (zahl.u || 0));
    });
    zeilen.push(zeile);
  });

  return zeilen.length === 1 ? null : zeilen;
}

/* Dieselben Zeilen als Text.
   trenner ";" -> CSV-Datei, trenner "\t" -> Zwischenablage (faellt in Excel
   direkt in die Spalten). */
export function baueTabelle(kopf, arten, kreise, mitVerbiss = true, trenner = ";") {
  const zeilen = baueZeilen(kopf, arten, kreise, mitVerbiss);
  if (!zeilen) return null;
  return zeilen.map((zeile) => zeile.join(trenner)).join("\n");
}
