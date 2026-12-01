import { SPEICHER_SCHLUESSEL, leererKreis } from "./konfiguration.js";
import { normDatum } from "./datum.js";

/* Die Aufnahme liegt auf dem Geraet, getrennt nach Person, Tag und Gebiet.

   Zuerst wurde nur eine einzige Aufnahme gespeichert; wer das Datum
   umstellte, schleppte die Zaehlung des Vortages mit. Dann bekam jeder Tag
   sein eigenes Blatt. Das reichte nicht: Wer an einem Tag zwei Abteilungen
   aufnahm, hatte die Zahlen der ersten weiter vor sich, und beim Abgleich
   wanderte die ganze Tagesaufnahme in die zweite Abteilung. Dasselbe galt
   fuer die Person - wer den Buchstaben wechselte, trug seine Zahlen unter
   dem neuen noch einmal ein.

   Ein Blatt ist deshalb genau das, was eine Aufnahme ausmacht: eine Person,
   an einem Tag, in einem Gebiet. Wird eines der drei umgestellt, gibt es ein
   neues Blatt; zurueckstellen holt das alte wieder hervor. Nur die
   Probekreisflaeche bleibt geraeteweit, die aendert sich nicht von Blatt zu
   Blatt.

   Die Fassung 3 des Speichers ist nie ausgeliefert worden, deshalb gibt es
   keinen Zwischenschritt: alte Staende wandern direkt hierher. */

export const heute = () => {
  const jetzt = new Date();
  const zweistellig = (n) => String(n).padStart(2, "0");
  return `${jetzt.getFullYear()}-${zweistellig(jetzt.getMonth() + 1)}-${zweistellig(jetzt.getDate())}`;
};

/* Ein neues Blatt startet ohne Baumarten: Die fest vorgegebenen sahen aus
   wie echte Daten, waren aber nur Beispiele. Gewaehlt wird in ArtenWahl,
   vorgewaehlt ist die Auswahl vom letzten Mal (VERJ_ARTEN_SCHLUESSEL). */
export const startBaumarten = () => [];
export const VERJ_ARTEN_SCHLUESSEL = "verjuengung:arten";

/* Mit oder ohne Verbiss - das Handy merkt sich die letzte Wahl fuer das
   naechste neue Blatt. Ohne gemerkte Wahl: mit Verbiss, wie bisher. */
const MIT_VERBISS_SCHLUESSEL = "verjuengung:mitVerbiss";
export function mitVerbissGemerkt() {
  try {
    return localStorage.getItem(MIT_VERBISS_SCHLUESSEL) !== "false";
  } catch {
    return true;
  }
}
export function merkeMitVerbiss(an) {
  try {
    localStorage.setItem(MIT_VERBISS_SCHLUESSEL, an ? "true" : "false");
  } catch {
    // Nicht merken zu koennen kostet nur einen Tipp beim naechsten Blatt.
  }
}

/* Der Schluessel eines Blattes: Person, Tag, Gebiet. Person und Gebiet
   werden getrimmt, damit "4138 b1" und "4138 b1 " nicht zwei Blaetter
   ergeben. Der senkrechte Strich trennt; er kommt in einem Buchstaben nicht
   vor und ein Datum hat immer zehn Zeichen, die Trennung ist also
   eindeutig. */
export const blattSchluessel = (trupp, datum, abteilung) =>
  `${String(trupp ?? "").trim()}|${datum}|${String(abteilung ?? "").trim()}`;

export const leeresBlatt = (arten) => ({
  arten: arten?.length ? arten : startBaumarten(),
  kreise: [leererKreis(1)],
  aktiv: 0,
  // Schon hochgeladene Kombinationen aus Kreis und Baumart - siehe Abgleich.
  gesendet: [],
  // Mit Verbissansprache gezaehlt? Gilt fuer das ganze Blatt.
  mitVerbiss: mitVerbissGemerkt(),
});

const blattAus = (roh, arten) => ({
  arten: roh?.arten?.length ? roh.arten : arten?.length ? arten : startBaumarten(),
  kreise: roh?.kreise?.length ? roh.kreise : [leererKreis(1)],
  aktiv: typeof roh?.aktiv === "number" ? roh.aktiv : 0,
  gesendet: Array.isArray(roh?.gesendet) ? roh.gesendet : [],
  // Aeltere Blaetter kennen das Feld nicht - sie wurden alle mit Verbiss gezaehlt.
  mitVerbiss: roh?.mitVerbiss !== false,
});

export function ladeAlles() {
  const standard = { trupp: "", radius: "100", datum: heute(), abteilung: "", blaetter: {} };

  let roh;
  try {
    roh = localStorage.getItem(SPEICHER_SCHLUESSEL);
  } catch {
    return standard;
  }
  if (!roh) return standard;

  let daten;
  try {
    daten = JSON.parse(roh);
  } catch {
    // Kaputter Speicherstand: lieber frisch anfangen als gar nicht starten.
    return standard;
  }

  // Aktueller Stand: Blaetter nach Tag und Gebiet.
  if (daten?.version === 3 && daten.blaetter) {
    return {
      trupp: daten.trupp ?? "",
      radius: daten.radius ?? "100",
      datum: daten.datum || heute(),
      abteilung: daten.abteilung ?? "",
      blaetter: daten.blaetter,
    };
  }

  /* Stand mit Blaettern je Tag: das Gebiet lag im Blatt und wird jetzt Teil
     des Schluessels. Kein Datenverlust - jedes Blatt behaelt sein Gebiet. */
  if (daten?.version === 2 && daten.tage) {
    const datum = daten.datum || heute();
    const trupp = daten.trupp ?? "";
    const blaetter = {};
    for (const [tag, inhalt] of Object.entries(daten.tage)) {
      // Die Person lag geraeteweit - diese Zaehlungen sind ihre.
      blaetter[blattSchluessel(trupp, tag, inhalt?.abteilung)] = blattAus(inhalt);
    }
    return {
      trupp,
      radius: daten.radius ?? "100",
      datum,
      abteilung: (daten.tage[datum]?.abteilung ?? "").trim(),
      blaetter,
    };
  }

  // Aeltester Stand: eine einzelne Aufnahme ohne Blaetter.
  const kopf = daten?.kopf ?? {};
  const datum = normDatum(String(kopf.datum ?? "").trim()) || heute();
  const abteilung = String(kopf.abteilung ?? "").trim();
  const trupp = kopf.trupp ?? "";
  return {
    trupp,
    radius: kopf.radius ?? "100",
    datum,
    abteilung,
    blaetter: { [blattSchluessel(trupp, datum, abteilung)]: blattAus(daten) },
  };
}

export function speichereAlles(stand) {
  localStorage.setItem(SPEICHER_SCHLUESSEL, JSON.stringify({ version: 3, ...stand }));
}
