import { useState, useEffect, useRef } from "react";
import { farben } from "../konfiguration.js";
import { useT } from "../sprache.js";
import { verbinde, aufGeraetHoeren, geraetName } from "../geraet.js";

/* Ein Knopf, der einen Wert vom Messgeraet holt.
   art = "distanz" (Vertex) oder "position" (GNSS-Stab).
   Tippen: verbinden (beim ersten Mal Geraet waehlen), dann auf die naechste
   passende Messung warten und sie an onWert geben. Der Knopf ist immer
   einzeilig und gleich hoch - der Zustand steht nur im Text. */
export default function GeraetKnopf({ art, onWert, text, gross = false }) {
  const t = useT();
  const [zustand, setZustand] = useState("bereit"); // bereit | verbinde | wartet
  const [meldung, setMeldung] = useState("");
  const ab = useRef(null);

  useEffect(() => () => ab.current?.(), []);

  const warte = () => {
    setZustand("wartet");
    ab.current?.();
    ab.current = aufGeraetHoeren((w) => {
      if (w.typ !== art) return;
      ab.current?.();
      ab.current = null;
      setZustand("bereit");
      onWert(w);
      setMeldung(
        art === "distanz"
          ? `✓ ${w.m.toFixed(2).replace(".", ",")} m`
          : `✓ ±${String(w.genauigkeit).replace(".", ",")} m`,
      );
    });
  };

  const tippen = async () => {
    if (zustand === "wartet") {
      ab.current?.();
      ab.current = null;
      setZustand("bereit");
      return;
    }
    setMeldung("");
    if (geraetName()) return warte();
    setZustand("verbinde");
    try {
      await verbinde();
      warte();
    } catch (e) {
      setZustand("bereit");
      if (e?.name === "NotFoundError") return; // Auswahl abgebrochen
      setMeldung(
        e?.grund === "kein-bluetooth"
          ? t("Kein Bluetooth in diesem Browser (Chrome auf Android nötig)")
          : e?.grund === "kein-kanal"
            ? t("Gerät sendet auf unbekanntem Kanal – ⚙ Bluetooth-Test nutzen")
            : t("Verbindung fehlgeschlagen"),
      );
    }
  };

  const beschriftung =
    zustand === "verbinde"
      ? t("📶 Verbinde …")
      : zustand === "wartet"
        ? art === "distanz"
          ? t("📶 Jetzt am Vertex messen … (Tippen = abbrechen)")
          : t("📶 Warte auf Position … (Tippen = abbrechen)")
        : text;

  return (
    <div style={{ display: gross ? "block" : "flex", alignItems: "center", gap: 8, marginTop: gross ? 0 : 6, minHeight: 38 }}>
      <button
        onClick={tippen}
        style={
          gross
            ? {
                /* Gleiche Groesse wie der Handy-Knopf daneben - beim
                   Umschalten der Quelle springt nichts. */
                width: "100%", minWidth: 0, background: farben.surfaceHi,
                border: `1px solid ${zustand === "bereit" ? farben.line : farben.unverb}`,
                color: farben.text, borderRadius: 10, padding: "13px 11px", fontSize: 15,
                cursor: "pointer", textAlign: "left",
                whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }
            : {
                flex: "0 1 auto", minWidth: 0, background: "transparent",
                border: `1px dashed ${zustand === "bereit" ? farben.line : farben.unverb}`,
                color: zustand === "bereit" ? farben.muted : farben.text,
                borderRadius: 8, padding: "9px 12px", fontSize: 13, cursor: "pointer",
                whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }
        }
      >
        {beschriftung}
      </button>
      {/* Gross: Erfolg zeigt schon die Koordinate darunter, hier nur Fehler. */}
      {(!gross || (meldung && !meldung.startsWith("✓"))) && (
        <span style={{ display: gross ? "block" : "inline", marginTop: gross ? 4 : 0, fontSize: 11, color: farben.muted, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
          {meldung}
        </span>
      )}
    </div>
  );
}
