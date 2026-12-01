import { farben } from "../konfiguration.js";

/* Vorschlaege waehrend des Tippens: Nach zwei, drei Buchstaben stehen
   passende Namen zum Antippen da, man muss das Wort nicht ausschreiben.

   Die Zeile hat immer dieselbe Hoehe, auch leer - sonst schoebe sie beim
   ersten Buchstaben alles darunter nach unten. Passen mehr Namen hinein
   als Platz ist, wischt man seitlich.

   Treffer: zuerst Namen, die mit dem Getippten anfangen, dann solche, in
   denen ein Wort damit anfaengt ("eiche" findet auch "Trauben-Eiche"). */
const HOEHE = 44;
const HOECHSTENS = 8;

export function passendeNamen(text, namen, ausschliessen = []) {
  const such = text.trim().toLowerCase();
  if (!such) return [];
  const weg = new Set(ausschliessen.map((n) => n.toLowerCase()));
  const einmal = [...new Set(namen)].filter((n) => !weg.has(n.toLowerCase()));
  const anfang = einmal.filter((n) => n.toLowerCase().startsWith(such));
  const wort = einmal.filter(
    (n) => !anfang.includes(n) && n.toLowerCase().split(/[\s-]+/).some((w) => w.startsWith(such)),
  );
  return [...anfang, ...wort]
    .filter((n) => n.toLowerCase() !== such)
    .slice(0, HOECHSTENS);
}

export default function TippVorschlaege({ text, namen, ausschliessen, anzeigeName, onWahl }) {
  const treffer = passendeNamen(text, namen, ausschliessen);
  return (
    <div
      style={{
        height: HOEHE,
        display: "flex",
        alignItems: "center",
        gap: 6,
        overflowX: "auto",
        overflowY: "hidden",
        whiteSpace: "nowrap",
        overscrollBehaviorX: "contain",
        scrollbarWidth: "none",
      }}
    >
      {treffer.map((name) => (
        <button
          key={name}
          // mousedown statt click: sonst verliert das Eingabefeld zuerst den
          // Fokus, und wo es beim Verlassen schon uebernimmt, kaeme der
          // halbe Name in die Liste.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onWahl(name)}
          style={{
            flex: "0 0 auto",
            background: farben.surfaceHi,
            border: `1px solid ${farben.unverb}`,
            color: farben.text,
            borderRadius: 999,
            padding: "8px 12px",
            fontSize: 13,
            cursor: "pointer",
            WebkitTapHighlightColor: "transparent",
          }}
        >
          {anzeigeName ? anzeigeName(name) : name}
        </button>
      ))}
    </div>
  );
}
