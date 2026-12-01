import { useState } from "react";
import { farben } from "../konfiguration.js";
import { useT, holeSprache } from "../sprache.js";
import { ANLEITUNG } from "../anleitung.js";

/* Die Anleitung zum gerade offenen Arbeitsbereich.

   Klappt unter der Kopfleiste auf wie die Einstellungen, statt ein Fenster
   darueber zu legen: Wer im Bestand nachliest, will danach ohne Suchen
   weiterzaehlen. Immer nur ein Abschnitt offen, sonst ist die Anleitung
   laenger als der Bildschirm. */
export default function Anleitung({ seite, titel, onSchliessen }) {
  const t = useT();
  const [offen, setOffen] = useState(0);
  const abschnitte = ANLEITUNG[seite]?.[holeSprache()] ?? ANLEITUNG[seite]?.de ?? [];

  return (
    <div
      className="no-print"
      style={{
        maxWidth: 560,
        margin: "0 auto",
        padding: "10px 14px 12px",
        borderBottom: `1px solid ${farben.line}`,
        background: farben.surface,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: farben.text }}>
          {t("Anleitung")} · {titel}
        </div>
        <button
          onClick={onSchliessen}
          aria-label={t("Schließen")}
          style={{
            background: "transparent",
            border: "none",
            color: farben.muted,
            fontSize: 20,
            padding: "10px 12px",
            marginRight: -12,
            cursor: "pointer",
          }}
        >
          ×
        </button>
      </div>

      {abschnitte.map((abschnitt, i) => {
        const istOffen = offen === i;
        return (
          <div
            key={abschnitt.titel}
            style={{ border: `1px solid ${farben.line}`, borderRadius: 10, marginTop: 8 }}
          >
            <button
              onClick={() => setOffen(istOffen ? -1 : i)}
              aria-expanded={istOffen}
              style={{
                width: "100%",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "transparent",
                border: "none",
                color: farben.text,
                fontSize: 14,
                fontWeight: istOffen ? 700 : 400,
                padding: "13px 12px",
                textAlign: "left",
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
              }}
            >
              <span>
                {i + 1}. {abschnitt.titel}
              </span>
              <span style={{ color: farben.muted }}>{istOffen ? "▴" : "▾"}</span>
            </button>
            {istOffen && (
              <ul
                style={{
                  margin: 0,
                  padding: "0 12px 12px 30px",
                  color: farben.text,
                  fontSize: 14,
                  lineHeight: 1.55,
                }}
              >
                {abschnitt.punkte.map((punkt) => (
                  <li key={punkt} style={{ marginBottom: 6 }}>
                    {punkt}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
