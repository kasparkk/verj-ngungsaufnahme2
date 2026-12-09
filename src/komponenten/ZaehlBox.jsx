import { useState, useRef } from "react";
import { farben } from "../konfiguration.js";
import Strichliste from "./Strichliste.jsx";
import { useT } from "../sprache.js";
import { useEinstellungen } from "../einstellungen.js";
import { stups, GEZAEHLT } from "../stups.js";

/* Eine Zaehlbox (verbissen bzw. unverbissen) fuer eine Baumart.

   Die ganze Flaeche ist der Plus-Knopf - im Gelaende mit Handschuhen soll man
   nicht zielen muessen. Unten rechts sitzen drei kleine Knoepfe: "+5" legt
   fuenf auf einmal drauf, "−" zieht eins ab, "✎" oeffnet ein Zahlenfeld zum
   direkten Eintippen.

   Das "+5" ist gefuellt statt umrandet: Hinzufuegen und Berichtigen sollen
   sich auf den ersten Blick unterscheiden. Bei siebzig Kiefern im Probekreis
   ist einzeln tippen sonst die halbe Aufnahmezeit.

   gross=true macht die Box etwas groesser (fuer "unverbissen", die haeufigere
   Eingabe).

   kompakt=true: feste, niedrige Hoehe und keine Strichliste. Die Strichliste
   wuchs mit jeder Pflanze in die Hoehe und schob alle Baumarten darunter
   nach unten; so passen drei bis vier Baumarten auf einen Bildschirm. */
export default function ZaehlBox({ label, wert, farbe, onPlus, onMinus, onSet, gross, kompakt }) {
  const t = useT();
  const { stups: stupsAn } = useEinstellungen();
  const [eingabe, setEingabe] = useState(false);

  /* Ein Ticken, wenn gezaehlt ist. Mit Handschuh und Blick im Bestand
     merkt man sonst erst an der Zahl, ob der Tipp ankam - und dafuer
     muss man hinsehen. Abschaltbar, weil es bei siebzig Kiefern im
     Probekreis auch nerven kann. */
  // Verhindert, dass das Wegtippen aus dem Zahlenfeld zusaetzlich als Plus zaehlt:
  // Blur- und Klick-Ereignis derselben Beruehrung folgen kurz hintereinander.
  const klickUnterdruecken = useRef(false);

  const uebernehmen = (rohwert) => {
    const zahl = parseInt(rohwert, 10);
    if (Number.isFinite(zahl) && zahl >= 0) onSet(zahl);
    setEingabe(false);
  };

  /* Die drei Knoepfe stehen UNTER der Box, nicht mehr darin.

     Die ganze Box ist der Plus-Knopf. Solange "−", "+5" und "✎" darin
     sassen, zaehlte ein knapp danebengegangener Tipp auf "−" eins DAZU -
     genau das Gegenteil, und man merkt es nicht. Draussen bekommen sie
     ausserdem volle Groesse (44 px hoch), was mit Handschuhen zaehlt. */
  const knopf = {
    flex: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: 44,
    borderRadius: 10,
    lineHeight: 1,
    cursor: "pointer",
    WebkitTapHighlightColor: "transparent",
    touchAction: "manipulation",
  };

  const zahlStil = {
    fontSize: kompakt ? 30 : gross ? 46 : 40,
    fontWeight: 700,
    lineHeight: 1.05,
    fontVariantNumeric: "tabular-nums",
    marginTop: 2,
  };

  return (
    <div
      style={{
        flex: gross ? 1.18 : 1,
        // Damit die Spalte in schmalen Reihen mitschrumpft statt die Seite zu weiten.
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
    <div
      onClick={() => {
        if (klickUnterdruecken.current) return;
        if (stupsAn) stups(GEZAEHLT);
        onPlus();
      }}
      role="button"
      aria-label={label}
      style={{
        minWidth: 0,
        minHeight: kompakt ? undefined : gross ? 118 : 104,
        height: kompakt ? 96 : undefined,
        boxSizing: kompakt ? "border-box" : undefined,
        display: "flex",
        flexDirection: "column",
        background: farben.surfaceHi,
        border: `2px solid ${farbe}`,
        borderRadius: 14,
        color: farben.text,
        padding: kompakt ? "7px 10px" : "10px 12px",
        textAlign: "left",
        cursor: eingabe ? "default" : "pointer",
        WebkitTapHighlightColor: "transparent",
        touchAction: "manipulation",
        position: "relative",
      }}
    >
      <div
        style={{
          fontSize: 11,
          letterSpacing: 0.4,
          textTransform: "uppercase",
          color: farbe,
        }}
      >
        {label}
      </div>

      {eingabe ? (
        <input
          type="number"
          inputMode="numeric"
          min="0"
          autoFocus
          defaultValue={wert}
          onClick={(e) => e.stopPropagation()}
          onBlur={(e) => {
            uebernehmen(e.target.value);
            klickUnterdruecken.current = true;
            setTimeout(() => {
              klickUnterdruecken.current = false;
            }, 0);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") uebernehmen(e.target.value);
          }}
          style={{
            ...zahlStil,
            width: "80%",
            background: "transparent",
            border: "none",
            borderBottom: `1px solid ${farbe}`,
            color: farben.text,
            outline: "none",
            padding: 0,
          }}
        />
      ) : (
        <div style={zahlStil}>{wert}</div>
      )}

      {!kompakt && <Strichliste n={wert} color={farbe} />}

    </div>

      <div style={{ display: "flex", gap: 6 }}>
        <div
          onClick={() => {
            if (wert === 0) return;
            if (stupsAn) stups(GEZAEHLT);
            onMinus();
          }}
          role="button"
          aria-label={t("Eins abziehen")}
          style={{
            ...knopf,
            border: `1px solid ${farbe}`,
            color: wert === 0 ? farben.muted : farbe,
            fontSize: 20,
            pointerEvents: wert === 0 ? "none" : "auto",
          }}
        >
          −
        </div>
        <div
          onClick={() => {
            if (stupsAn) stups(GEZAEHLT);
            onSet(wert + 5);
          }}
          role="button"
          aria-label={t("Fünf dazu")}
          style={{ ...knopf, background: farbe, color: farben.bg, fontSize: 15, fontWeight: 700 }}
        >
          +5
        </div>
        {/* Der Stift bleibt grau: ein Knopf fuer den Ausnahmefall. */}
        <div
          onClick={() => setEingabe(true)}
          role="button"
          aria-label={t("Zahl eingeben")}
          style={{ ...knopf, border: `1px solid ${farben.line}`, color: farben.muted, fontSize: 15 }}
        >
          ✎
        </div>
      </div>
    </div>
  );
}
