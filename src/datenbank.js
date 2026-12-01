import { SUPABASE_URL, SUPABASE_KEY } from "./konfiguration.js";
import { t } from "./sprache.js";

const kopfzeilen = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
};

/* Der kostenlose Tarif von Supabase legt eine Datenbank schlafen, wenn sie
   etwa eine Woche lang nicht benutzt wurde. Sie antwortet dann mit einem
   Serverfehler - und in der App sah das bisher aus wie "nichts eingetragen"
   statt wie "Datenbank schlaeft". Genau dieser Unterschied entscheidet aber,
   ob man weitersucht oder Bescheid gibt.

   Wichtig: Eine schlafende Datenbank wacht NICHT davon auf, dass man sie
   anfragt - sie muss im Supabase-Konto geweckt werden. Wer im Gelaende
   darauf wartet, wartet vergebens. Die eigenen Zahlen auf dem Geraet sind
   davon nie betroffen; der Abgleich holt alles nach, sobald sie wieder
   laeuft. */
const SCHLAEFT = [500, 502, 503, 504, 521, 522, 540, 544];

export const istSchlafend = (status) => SCHLAEFT.includes(status);

/* Als Funktion und nicht als Konstante: Der Text wird erst gebraucht,
   wenn es klemmt - und dann in der Sprache, die gerade eingestellt ist.
   Eine Konstante waere beim Laden der Datei festgelegt worden. */
export const ruheHinweis = () =>
  t(
    "Datenbank nicht erreichbar – sie schläft vermutlich (kostenloser Tarif, nach etwa einer Woche ohne Nutzung). Sie muss einmal im Supabase-Konto geweckt werden, von allein passiert das nicht. Die eigenen Zahlen auf diesem Gerät sind davon nicht betroffen und werden nachgetragen.",
  );

/* Ein Fehler, der vom Server kommt - im Unterschied zu "gar kein Netz".
   Die Unterscheidung am Text abzulesen hat frueher gereicht, solange es
   nur eine Sprache gab; mit zwei muss sie am Fehler selbst haengen. */
function vomServer(text) {
  const fehler = new Error(text);
  fehler.vomServer = true;
  return fehler;
}

/* Schickt die gezaehlten Zeilen hoch. Gleiche Kombination aus Person, Datum,
   Kreis und Baumart wird ueberschrieben statt doppelt angelegt - deshalb darf
   der automatische Abgleich beliebig oft laufen. */
export async function zeilenHochladen(zeilen) {
  const antwort = await fetch(
    /* Das Gebiet gehoert in den Schluessel. Ohne es galten zwei Abteilungen mit
   derselben Kreisnummer am selben Tag als dieselbe Zeile - die zweite
   ueberschrieb die erste stillschweigend. */
    `${SUPABASE_URL}/rest/v1/verjuengung?on_conflict=trupp,aufnahmedatum,abteilung,kreis,baumart`,
    {
      method: "POST",
      headers: {
        ...kopfzeilen,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(zeilen),
    }
  );

  if (antwort.ok) return { ok: true };

  // Grund mitgeben, damit die Anzeige nicht nur "fehlgeschlagen" sagen muss.
  const text = await antwort.text();
  console.error("Supabase:", antwort.status, text);
  let grund = "";
  try {
    grund = JSON.parse(text).message || "";
  } catch {
    grund = text.slice(0, 80);
  }
  return { ok: false, status: antwort.status, grund };
}

// Filter auf Abteilung und (falls vorhanden) Datum, wie ihn beide Abrufe brauchen.
function filter(abteilung, datum) {
  const nachAbteilung = abteilung
    ? `abteilung=eq.${encodeURIComponent(abteilung)}`
    : "abteilung=is.null";
  const nachDatum = datum ? `&aufnahmedatum=eq.${datum}` : "";
  return `${nachAbteilung}${nachDatum}`;
}

/* Ergebnis aller Personen: fertige Auswertung aus der Datenbank-Sicht plus
   alle Einzelzeilen (fuer die Kreis-Zaehlung je Person und die Liste). */
export async function ergebnisAllePersonen(abteilung, datum) {
  const wo = filter(abteilung, datum);

  const [auswertung, rohzeilen] = await Promise.all([
    fetch(`${SUPABASE_URL}/rest/v1/verjuengung_auswertung?select=*&${wo}`, { headers: kopfzeilen }),
    /* Koordinaten und Kreisflaeche kommen mit, damit sich aus derselben
       Abfrage auch die Probekreisliste und der Export bauen lassen. */
    fetch(
      `${SUPABASE_URL}/rest/v1/verjuengung` +
        `?select=trupp,abteilung,aufnahmedatum,kreis,kreisflaeche,baumart,verbissen,unverbissen,ohne_verbiss,lat,lon,genauigkeit_m` +
        `&${wo}`,
      { headers: kopfzeilen }
    ),
  ]);

  if (!auswertung.ok || !rohzeilen.ok) {
    const status = auswertung.ok ? rohzeilen.status : auswertung.status;
    throw vomServer(
      istSchlafend(status) ? ruheHinweis() : t("Abruf fehlgeschlagen ({status})", { status }),
    );
  }

  return { auswertung: await auswertung.json(), zeilen: await rohzeilen.json() };
}

/* Ergebnis einer einzelnen Person. Die Datenbank-Sicht fasst immer alle
   Personen zusammen, deshalb wird hier aus den Einzelzeilen selbst gerechnet. */
export async function ergebnisEinePerson(person, abteilung, datum) {
  const antwort = await fetch(
    `${SUPABASE_URL}/rest/v1/verjuengung` +
      `?select=trupp,abteilung,aufnahmedatum,kreis,kreisflaeche,baumart,verbissen,unverbissen,ohne_verbiss,lat,lon,genauigkeit_m` +
      `&trupp=eq.${encodeURIComponent(person)}&${filter(abteilung, datum)}`,
    { headers: kopfzeilen }
  );

  if (!antwort.ok) {
    throw vomServer(
      istSchlafend(antwort.status)
        ? ruheHinweis()
        : t("Abruf fehlgeschlagen ({status})", { status: antwort.status }),
    );
  }

  const zeilen = await antwort.json();
  const kreiseGesamt = new Set(zeilen.map((z) => z.kreis)).size;
  const flaeche = zeilen.length ? Number(zeilen[0].kreisflaeche) || 100 : 100;

  const jeBaumart = new Map();
  zeilen.forEach((z) => {
    const eintrag = jeBaumart.get(z.baumart) || {
      baumart: z.baumart,
      verbissen: 0,
      unverbissen: 0,
      ohneVerbiss: 0,
    };
    // Ohne Verbissansprache gezaehlt: zaehlt in gesamt, nicht im Verbiss-Anteil.
    if (z.ohne_verbiss) eintrag.ohneVerbiss += z.verbissen + z.unverbissen;
    else {
      eintrag.verbissen += z.verbissen;
      eintrag.unverbissen += z.unverbissen;
    }
    jeBaumart.set(z.baumart, eintrag);
  });

  const auswertung = [...jeBaumart.values()].map(({ ohneVerbiss, ...eintrag }) => {
    const angesprochen = eintrag.verbissen + eintrag.unverbissen;
    const gesamt = angesprochen + ohneVerbiss;
    return {
      ...eintrag,
      gesamt,
      verbiss_prozent: angesprochen ? Math.round((eintrag.verbissen / angesprochen) * 1000) / 10 : null,
      kreise_gesamt: kreiseGesamt,
      stueck_je_ha: kreiseGesamt && flaeche ? Math.round((gesamt * 10000) / (kreiseGesamt * flaeche)) : null,
    };
  });

  return { auswertung, zeilen, kreiseGesamt };
}
