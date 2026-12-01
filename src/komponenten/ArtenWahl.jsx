import { useState } from "react";
import { farben } from "../konfiguration.js";
import { useT } from "../sprache.js";
import TippVorschlaege from "./TippVorschlaege.jsx";

/* Baumarten fuer ein neues Blatt waehlen.

   Fest vorgegebene Arten sahen aus wie echte Daten, waren aber nur
   Beispiele. Stattdessen waehlt man hier, vorgewaehlt ist die Auswahl vom
   letzten Mal - meist reicht also ein Tipp.

   Antippen aendert nur das Aussehen eines Knopfes, nie die Reihenfolge:
   Sonst spraenge der naechste Knopf unter dem Finger weg. Eigene Arten
   kommen hinten dazu und sind gleich angehakt.

   vorschlaege: Namen, haeufigste zuerst. gemerkt: Auswahl vom letzten Mal.
   onEigene(name) darf einen Fehlertext liefern; "" heisst in Ordnung. */
const ZUERST_SICHTBAR = 8;

export function gemerkteArten(schluessel) {
  try {
    const roh = JSON.parse(localStorage.getItem(schluessel));
    return Array.isArray(roh) ? roh.filter((n) => typeof n === "string" && n.trim()) : [];
  } catch {
    return [];
  }
}

/* dazu: true haengt Neues hinten an die bisherige Liste an, statt sie zu
   ersetzen - wenn nicht vorgewaehlt wird, waehlt man oft nur einen Teil,
   und der Rest soll trotzdem angeboten bleiben. Bekanntes behaelt seinen
   Platz, damit die Knoepfe nicht umsortiert werden, waehrend man tippt.
   Wird die Liste zu lang, fallen die aeltesten vorne weg. */
const HOECHSTENS_GEMERKT = 24;
export function merkeArten(schluessel, namen, dazu = false) {
  const liste = dazu ? [...gemerkteArten(schluessel), ...namen] : namen;
  const einmal = liste.filter(
    (n, i) => liste.findIndex((m) => m.toLowerCase() === n.toLowerCase()) === i,
  );
  try {
    localStorage.setItem(schluessel, JSON.stringify(einmal.slice(-HOECHSTENS_GEMERKT)));
  } catch {
    // Nicht merken zu koennen kostet nur einen Tipp beim naechsten Blatt.
  }
}

/* allgemein: nicht nur Baeume - in der Verjuengung zaehlt mancher auch
   Straeucher oder anderes. Dann heisst es „Art“ statt „Baumart“, und es
   gibt keine Vorschlagsliste: Angeboten wird nur, was diese Person zuletzt
   gezaehlt hat, alles andere traegt sie selbst ein. */
export default function ArtenWahl({
  vorschlaege,
  gemerkt,
  anzeigeName,
  onEigene,
  onFertig,
  allgemein,
  tippNamen = [],
  // false: zuletzt Gezaehltes wird angeboten, aber nicht angehakt.
  vorwaehlen = true,
}) {
  const t = useT();
  const [gewaehlt, setGewaehlt] = useState(() => (vorwaehlen ? [...gemerkt] : []));
  const [eigene, setEigene] = useState([]);
  const [alleOffen, setAlleOffen] = useState(false);
  const [entwurf, setEntwurf] = useState("");
  const [fehler, setFehler] = useState("");

  const gleich = (a, b) => a.toLowerCase() === b.toLowerCase();
  const einmal = (namen) => namen.filter((n, i) => namen.findIndex((m) => gleich(m, n)) === i);

  // Die Reihenfolge haengt nur davon ab, ob „alle“ offen ist - nicht von der Auswahl.
  const liste = allgemein ? [] : vorschlaege;
  const vorne = einmal([...gemerkt, ...einmal(liste).slice(0, ZUERST_SICHTBAR)]);
  const sichtbar = einmal([...(alleOffen ? [...vorne, ...liste] : vorne), ...eigene]);
  const versteckt = einmal(liste).filter((n) => !vorne.some((m) => gleich(m, n))).length;

  const umschalten = (name) =>
    setGewaehlt((alt) =>
      alt.some((n) => gleich(n, name)) ? alt.filter((n) => !gleich(n, name)) : [...alt, name],
    );

  const eigeneDazu = (gewaehlterName) => {
    const name = (gewaehlterName ?? entwurf).trim();
    if (!name) return;
    const vorhanden = sichtbar.find((n) => gleich(n, name)) ?? liste.find((n) => gleich(n, name));
    if (vorhanden) {
      if (!gewaehlt.some((n) => gleich(n, vorhanden))) setGewaehlt((alt) => [...alt, vorhanden]);
      if (!sichtbar.some((n) => gleich(n, vorhanden))) setEigene((alt) => [...alt, vorhanden]);
      setEntwurf("");
      setFehler("");
      return;
    }
    const grund = onEigene ? onEigene(name) : "";
    if (grund) {
      setFehler(grund);
      return;
    }
    setEigene((alt) => [...alt, name]);
    setGewaehlt((alt) => [...alt, name]);
    setEntwurf("");
    setFehler("");
  };

  const chip = (name) => {
    const an = gewaehlt.some((n) => gleich(n, name));
    return (
      <button
        key={name}
        onClick={() => umschalten(name)}
        aria-pressed={an}
        style={{
          background: an ? farben.unverb : "transparent",
          border: `1px solid ${an ? farben.unverb : farben.line}`,
          color: an ? farben.bg : farben.muted,
          fontWeight: 600,
          borderRadius: 999,
          padding: "9px 12px",
          fontSize: 13,
          cursor: "pointer",
          WebkitTapHighlightColor: "transparent",
        }}
      >
        {/* Feste Breite fuer + bzw. Haken, damit der Knopf beim Antippen
            nicht breiter wird und die Zeile umbricht. */}
        <span style={{ display: "inline-block", width: "1.1em", textAlign: "left" }}>
          {an ? "✓" : "+"}
        </span>
        {anzeigeName(name)}
      </button>
    );
  };

  return (
    <div
      style={{
        background: farben.surface,
        border: `1px solid ${farben.line}`,
        borderRadius: 14,
        padding: "12px 12px 14px",
        marginBottom: 14,
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 700 }}>{allgemein ? t("Was zählst du?") : t("Welche Baumarten zählst du?")}</div>
      <div style={{ fontSize: 12, color: farben.muted, margin: "2px 0 10px" }}>
        {gemerkt.length
          ? vorwaehlen
            ? t("Vorgewählt: deine Auswahl vom letzten Mal")
            : t("Zuletzt gezählt – antippen, oder unten Neues eintragen")
          : allgemein
            ? t("Unten eintragen, was du zählst")
            : t("Antippen zum Auswählen, eigene unten eintragen")}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {sichtbar.map(chip)}
        {!alleOffen && versteckt > 0 && (
          <button
            onClick={() => setAlleOffen(true)}
            style={{
              background: "transparent",
              border: `1px dashed ${farben.line}`,
              color: farben.muted,
              borderRadius: 999,
              padding: "9px 12px",
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {t("alle …")}
          </button>
        )}
      </div>

      {/* Das Beispiel steht ueber dem Feld, nicht als Platzhalter darin: Ein
          Platzhalter sieht aus wie ein schon eingetragener Wert (siehe
          pruefungen/felder.mjs). Zwei Beispiele, damit klar ist, dass nicht
          nur Baeume gemeint sind. */}
      {allgemein && (
        <div style={{ fontSize: 11, color: farben.muted, marginTop: 12 }}>
          {t("Alles zählbar, z. B. Eiche oder Brombeere")}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: allgemein ? 2 : 12 }}>
        <input
          value={entwurf}
          onChange={(e) => setEntwurf(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && eigeneDazu()}
          placeholder={allgemein ? t("Art eintragen") : t("eigene Baumart")}
          aria-label={allgemein ? t("Art eintragen") : t("eigene Baumart")}
          enterKeyHint="done"
          style={{
            flex: 1,
            minWidth: 0,
            background: "transparent",
            border: "none",
            borderBottom: `1px solid ${farben.line}`,
            color: farben.text,
            padding: "9px 0",
            fontSize: 16,
            outline: "none",
          }}
        />
        <button
          onClick={() => eigeneDazu()}
          style={{
            background: farben.surfaceHi,
            border: `1px solid ${farben.line}`,
            color: farben.text,
            borderRadius: 10,
            padding: "6px 14px",
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          {t("Hinzufügen")}
        </button>
      </div>
      <TippVorschlaege
        text={entwurf}
        namen={tippNamen}
        ausschliessen={gewaehlt}
        anzeigeName={anzeigeName}
        onWahl={(name) => eigeneDazu(name)}
      />
      {/* Platz fuer den Fehlertext ist immer da, damit nichts springt. */}
      <div style={{ fontSize: 11, color: farben.verb, minHeight: 16, marginTop: 4 }}>{fehler}</div>

      <button
        onClick={() => onFertig(gewaehlt)}
        disabled={!gewaehlt.length}
        style={{
          width: "100%",
          marginTop: 6,
          background: gewaehlt.length ? farben.unverb : "transparent",
          border: `1px solid ${gewaehlt.length ? farben.unverb : farben.line}`,
          color: gewaehlt.length ? farben.bg : farben.muted,
          borderRadius: 10,
          padding: "13px 0",
          fontSize: 15,
          fontWeight: 700,
          cursor: gewaehlt.length ? "pointer" : "default",
        }}
      >
        {allgemein
          ? gewaehlt.length === 1
            ? t("1 Art zählen")
            : gewaehlt.length
              ? t("{n} Arten zählen", { n: gewaehlt.length })
              : sichtbar.length
                ? t("Erst Arten antippen")
                : t("Erst oben etwas eintragen")
          : gewaehlt.length === 1
            ? t("1 Baumart zählen")
            : gewaehlt.length
              ? t("{n} Baumarten zählen", { n: gewaehlt.length })
              : t("Erst Baumarten antippen")}
      </button>
    </div>
  );
}
