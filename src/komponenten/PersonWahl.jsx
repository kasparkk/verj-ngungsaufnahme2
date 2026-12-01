import { useEffect, useRef } from "react";
import { farben } from "../konfiguration.js";
import { useT } from "../sprache.js";

/* Auswahl der aufnehmenden Person - ein Buchstabe, durchgeklickt.

   Freier Text war eine Falle: "c" und "C" galten der Datenbank als zwei
   verschiedene Personen, und ein vertippter Name legte eine eigene Spur an.
   Eine Reihe von 26 Knoepfen loeste das, brauchte aber die halbe
   Kopfzeile - im Gelaende zaehlt jede Zeile, die nicht gescrollt werden
   muss. Jetzt steht der Buchstabe zwischen zwei Pfeilen und braucht so viel
   Platz wie ein Eingabefeld.

   Die Pfeile zwangen zum Durchklicken, ohne die Nachbarn zu zeigen. Jetzt
   stehen alle Buchstaben nebeneinander in einer Zeile, die seitlich
   wischt; der gewaehlte rutscht in die Mitte. Ein Tipp waehlt direkt. */

const ALLE = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

// Aus einem gespeicherten Wert einen gueltigen Buchstaben machen - oder
// nichts. "c" wird zu "C", " b " zu "B", "ABCCCCC" zu nichts.
export function alsBuchstabe(wert) {
  const roh = String(wert ?? "").trim().toUpperCase();
  return /^[A-Z]$/.test(roh) ? roh : "";
}

export default function PersonWahl({ wert, setWert, warnen }) {
  const t = useT();
  const leiste = useRef(null);

  // Den gewaehlten Buchstaben in die Mitte der Leiste holen - beim Oeffnen
  // und nach jedem Wechsel, damit die Nachbarn links und rechts zu sehen sind.
  useEffect(() => {
    const box = leiste.current;
    const knopf = box?.querySelector('[data-gewaehlt="ja"]');
    if (!box || !knopf) return;
    box.scrollTo({
      left: knopf.offsetLeft - box.clientWidth / 2 + knopf.offsetWidth / 2,
      behavior: "smooth",
    });
  }, [wert]);

  const waehlen = (ziel) => {
    if (ziel === wert) return;
    const hinweis = wert ? warnen?.(wert, ziel) : "";
    if (hinweis && !window.confirm(hinweis)) return;
    setWert(ziel);
  };

  return (
    <div>
      <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>{t("PERSON")}</div>
      <div
        ref={leiste}
        role="radiogroup"
        aria-label={t("Gewählte Person")}
        style={{
          display: "flex",
          gap: 4,
          overflowX: "auto",
          scrollbarWidth: "none",
          WebkitOverflowScrolling: "touch",
          borderBottom: `1px solid ${farben.line}`,
          padding: "4px 0",
        }}
      >
        {ALLE.map((b) => {
          const an = b === wert;
          return (
            <button
              key={b}
              role="radio"
              aria-checked={an}
              data-gewaehlt={an ? "ja" : undefined}
              onClick={() => waehlen(b)}
              style={{
                flex: "0 0 auto",
                // 40 px: mit dem Daumen im Gelaende sicher zu treffen.
                minWidth: 40,
                height: 40,
                borderRadius: 8,
                border: `1px solid ${an ? farben.text : farben.line}`,
                background: an ? farben.text : "none",
                color: an ? farben.bg : farben.text,
                fontSize: 17,
                fontWeight: an ? 700 : 500,
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
              }}
            >
              {b}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Mit Namen statt anonym ----------

   Wer nicht anonym zaehlen will, traegt seinen Namen ein. Die alte Falle
   von freiem Text ("c" und "C" als zwei Personen, Vertipper als eigene
   Spur) wird hier abgefangen: Leerzeichen werden bereinigt, und ein Name,
   der bis auf Gross-/Kleinschreibung schon einmal benutzt wurde, wird in
   der gemerkten Schreibweise uebernommen. Gemerkte Namen stehen zum
   Antippen da, man tippt sie also selten neu. */

const NAMEN_SCHLUESSEL = "zaehlen:namen";
const MODUS_SCHLUESSEL = "zaehlen:personModus";

export function personWert(wert) {
  const roh = String(wert ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  return /^[a-z]$/i.test(roh) ? roh.toUpperCase() : roh;
}

export function gemerkteNamen() {
  try {
    const roh = JSON.parse(localStorage.getItem(NAMEN_SCHLUESSEL));
    return Array.isArray(roh) ? roh.filter((n) => typeof n === "string" && n.trim()) : [];
  } catch {
    return [];
  }
}

function merkeName(name) {
  const liste = [...gemerkteNamen().filter((n) => n.toLowerCase() !== name.toLowerCase()), name];
  try {
    localStorage.setItem(NAMEN_SCHLUESSEL, JSON.stringify(liste.slice(-20)));
  } catch {
    // Nicht merken zu koennen kostet nur einmal Tippen.
  }
}

export function personModusGemerkt() {
  try {
    return localStorage.getItem(MODUS_SCHLUESSEL) === "name" ? "name" : "anonym";
  } catch {
    return "anonym";
  }
}

export function merkePersonModus(modus) {
  try {
    localStorage.setItem(MODUS_SCHLUESSEL, modus);
  } catch {
    // Dann gilt beim naechsten Start wieder anonym.
  }
}

/* Den eingegebenen Namen in die gemerkte Schreibweise bringen. */
export function nameUebernehmen(eingabe) {
  const name = personWert(eingabe);
  if (!name) return "";
  const bekannt = gemerkteNamen().find((n) => n.toLowerCase() === name.toLowerCase());
  const ergebnis = bekannt ?? name;
  merkeName(ergebnis);
  return ergebnis;
}

export function NamenWahl({ wert, setWert, warnen }) {
  const t = useT();
  const istName = wert && !alsBuchstabe(wert);
  return (
    <div>
      <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6 }}>{t("NAME")}</div>
      <input
        key={wert}
        defaultValue={istName ? wert : ""}
        onBlur={(e) => {
          const ziel = nameUebernehmen(e.target.value);
          if (!ziel || ziel === wert) return;
          const hinweis = wert ? warnen?.(wert, ziel) : "";
          if (hinweis && !window.confirm(hinweis)) {
            e.target.value = istName ? wert : "";
            return;
          }
          setWert(ziel);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        enterKeyHint="done"
        autoComplete="name"
        placeholder={t("Vor- und Nachname")}
        aria-label={t("NAME")}
        style={{
          background: "transparent",
          border: "none",
          borderBottom: `1px solid ${farben.line}`,
          color: farben.text,
          padding: "11px 0",
          fontSize: 16,
          width: "100%",
          outline: "none",
        }}
      />
    </div>
  );
}
