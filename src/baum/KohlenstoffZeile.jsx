import { farben } from "../konfiguration.js";
import { useT, artName, zahlOrt } from "../sprache.js";
import { nk } from "../werkzeuge/zahlen.js";
import { kohlenstoff } from "./kohlenstoff.js";

/* Eine Zeile unter Vorrat/Grundflaeche/Staemme. Steht auch ohne Hoehe da
   (mit Strich), damit beim ersten Messwert nichts springt. */
export default function KohlenstoffZeile({ posten }) {
  const t = useT();
  const { co2, biomasse, ohneFaktor } = kohlenstoff(posten);
  const wert = (x) => (x > 0 ? nk(x, 0, zahlOrt()) : "–");
  return (
    <div style={{ fontSize: 13, marginTop: 10, lineHeight: 1.5, fontVariantNumeric: "tabular-nums" }}>
      {t("CO₂ ca. {c} t/ha · Biomasse {b} t/ha", { c: wert(co2), b: wert(biomasse) })}
      {ohneFaktor.length > 0 && (
        <span style={{ color: farben.muted }}>
          {t(" (ohne {arten})", { arten: ohneFaktor.map((a) => artName(a)).join(", ") })}
        </span>
      )}
    </div>
  );
}
