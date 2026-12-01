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

  /* Die drei kleinen Knoepfe stehen in einer eigenen Zeile am Fuss der Box.

     Zwei haben frueher frei schwebend unten rechts gesessen; mit dem dritten
     blieb der Strichliste daneben nur noch die Breite eines einzigen
     Fuenferbuendels, und sie wuchs in die Hoehe. Eine eigene Zeile kostet
     etwas Hoehe, gibt der Strichliste aber die volle Breite zurueck. */
  const kleinerKnopf = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 26,
    height: 26,
    borderRadius: 8,
    lineHeight: 1,
    cursor: "pointer",
    WebkitTapHighlightColor: "transparent",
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
      onClick={() => {
        if (klickUnterdruecken.current) return;
        if (stupsAn) stups(GEZAEHLT);
        onPlus();
      }}
      role="button"
      aria-label={label}
      style={{
        flex: gross ? 1.18 : 1,
        // Damit die Box in schmalen Reihen mitschrumpft statt die Seite zu weiten.
        minWidth: 0,
        minHeight: kompakt ? undefined : gross ? 118 : 104,
        height: kompakt ? 96 : undefined,
        boxSizing: kompakt ? "border-box" : undefined,
        /* Spalte, damit die Knopfreihe unten haengen kann: sonst steht sie in
           der einen Box direkt unter der Zahl und in der daneben erst unter
           einer dreizeiligen Strichliste - und man tippt daneben. */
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

      {/* Der Stift steht allein in der anderen Ecke.

          Aus dem Feldtest: Man kommt beim Zaehlen zu leicht darauf. Er sass
          als innerster der drei Knoepfe am naechsten zur Mitte der Box - und
          die ganze Box ist der Plus-Knopf, ein Tipp landet also oft dort.
          Jetzt sitzt er am weitesten vom Daumenweg entfernt, ist kleiner
          und nicht mehr in der Farbe der Box, sondern grau: ein Knopf fuer
          den Ausnahmefall, nicht fuer die Aufnahme. */}
      <div
        style={{
          display: "flex",
          gap: 6,
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: "auto",
          paddingTop: 8,
        }}
      >
        <div
          onClick={(e) => {
            e.stopPropagation();
            setEingabe(true);
          }}
          role="button"
          aria-label={t("Zahl eingeben")}
          style={{
            ...kleinerKnopf,
            width: 22,
            height: 22,
            border: `1px solid ${farben.line}`,
            color: farben.muted,
            fontSize: 11,
          }}
        >
          ✎
        </div>

        <div style={{ display: "flex", gap: 6 }}>
        <div
          onClick={(e) => {
            e.stopPropagation();
            if (wert === 0) return;
            if (stupsAn) stups(GEZAEHLT);
            onMinus();
          }}
          role="button"
          aria-label={t("Eins abziehen")}
          style={{
            ...kleinerKnopf,
            border: `1px solid ${farbe}`,
            color: wert === 0 ? farben.muted : farbe,
            fontSize: 16,
            pointerEvents: wert === 0 ? "none" : "auto",
          }}
        >
          −
        </div>

        <div
          onClick={(e) => {
            e.stopPropagation();
            if (stupsAn) stups(GEZAEHLT);
            onSet(wert + 5);
          }}
          role="button"
          aria-label={t("Fünf dazu")}
          style={{
            ...kleinerKnopf,
            width: 34,
            background: farbe,
            color: farben.bg,
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          +5
        </div>
        </div>
      </div>
    </div>
  );
}
