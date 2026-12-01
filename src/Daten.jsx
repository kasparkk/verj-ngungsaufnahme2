import { useMemo, useState } from "react";
import { farben } from "./konfiguration.js";
import { useT } from "./sprache.js";
import { zeigeDatum, wochentag } from "./datum.js";
import { ladeAlles, heute } from "./speicher.js";
import * as baumSpeicher from "./baum/speicher.js";
import * as monSpeicher from "./monitoring/speicher.js";

/* Daten: alles, was auf diesem Handy aufgenommen ist, an einer Stelle.
   Zaehlblaetter (je Person, Tag, Gebiet), Baummessungen (aktuelle und
   archivierte) und Monitoring-Punkte - nach Tag sortiert, neueste oben.
   Ein Tipp oeffnet den Eintrag in seinem Bereich.

   Wie geoeffnet wird: Die Bereiche lesen ihren Stand beim Oeffnen aus dem
   Speicher. Daten legt deshalb vorher fest, was dort aufgehen soll
   (Zaehlen: ein Merkzettel „oeffnen“, Monitoring: der aktive Punkt,
   Baeume: archivierte Messung zurueckholen), und wechselt dann. */

export const OEFFNEN_SCHLUESSEL = "verjuengung:oeffnen";

const summeBlatt = (blatt) =>
  (blatt.kreise ?? []).reduce(
    (s, k) => s + Object.values(k.counts ?? {}).reduce((a, z) => a + (z?.v ?? 0) + (z?.u ?? 0), 0),
    0,
  );

const baumZusammenfassung = (stand, t) => {
  if (stand.modus === "wzp") {
    const n = (stand.wzp?.arten ?? []).reduce((s, a) => s + (a.anzahl ?? 0), 0);
    return `${t("WZP")} · ${t("ZF")} ${stand.wzp?.zaehlfaktor ?? "–"} · ${n} ${t("Bäume gezählt")}`;
  }
  const n = (stand.flaechen ?? []).reduce((s, f) => s + (f.baeume ?? []).length, 0);
  return `${t("Einzelbäume")} · ${(stand.flaechen ?? []).length} ${t("Flächen")} · ${n} ${t("Bäume")}`;
};

function sammeln(t) {
  const eintraege = [];

  // Zaehlen: jedes Blatt mit mindestens einer Pflanze.
  const zaehl = ladeAlles();
  for (const [schluessel, blatt] of Object.entries(zaehl.blaetter ?? {})) {
    const [trupp, datum, abteilung] = schluessel.split("|");
    const summe = summeBlatt(blatt);
    if (!summe) continue;
    eintraege.push({
      art: "zaehlen",
      tag: datum,
      titel: `${abteilung ? `${t("Abt.")} ${abteilung}` : t("ohne Gebiet")} · ${trupp ? `${t("Person")} ${trupp}` : t("Keine Person")}`,
      dazu: `${(blatt.kreise ?? []).length} ${t("Kreise")} · ${summe} ${t("Pflanzen")}`,
      ziel: { trupp, datum, abteilung },
    });
  }

  // Baeume: die laufende Messung und das Archiv.
  const aktuell = baumSpeicher.laden();
  if (baumSpeicher.hatDaten(aktuell)) {
    eintraege.push({
      art: "baum",
      tag: heute(),
      titel: `${aktuell.ort || t("ohne Ortsangabe")} · ${t("aktuell")}`,
      dazu: baumZusammenfassung(aktuell, t),
      ziel: { aktuell: true },
    });
  }
  const archiv = baumSpeicher.archivLaden();
  archiv.forEach((e, i) => {
    eintraege.push({
      art: "baum",
      tag: String(e.zeit ?? "").slice(0, 10),
      titel: e.stand?.ort || t("ohne Ortsangabe"),
      dazu: baumZusammenfassung(e.stand ?? {}, t),
      ziel: { archiv: i },
    });
  });

  // Monitoring: jeder Punkt mit Inhalt.
  const mon = monSpeicher.laden();
  (mon.punkte ?? []).forEach((p, i) => {
    const leer = !p.lat && !(p.pflanzen ?? []).length && !p.gebiet;
    if (leer) return;
    eintraege.push({
      art: "monitoring",
      tag: p.datum || heute(),
      titel: `${t("Punkt")} ${p.nr}${p.gebiet ? ` · ${p.gebiet}` : ""}`,
      dazu: `${(p.pflanzen ?? []).length} ${t("Pflanzen")} · ${p.abgeschlossen ? t("abgeschlossen") : t("offen")}`,
      ziel: { punkt: i },
      offen: !p.abgeschlossen,
    });
  });

  return eintraege.sort((a, b) => (a.tag < b.tag ? 1 : a.tag > b.tag ? -1 : 0));
}

/* Sicherung: alle Speicherstaende der App als eine JSON-Datei. */
function allesExportieren() {
  const daten = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (/^(verjuengung|baummessung|baum|monitoring|zaehlen|app):/.test(k)) {
      try {
        daten[k] = JSON.parse(localStorage.getItem(k));
      } catch {
        daten[k] = localStorage.getItem(k);
      }
    }
  }
  const blob = new Blob([JSON.stringify({ erstellt: new Date().toISOString(), daten }, null, 1)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `verjuengung-sicherung-${heute()}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

const ZEICHEN = { zaehlen: "🌱", baum: "🌲", monitoring: "📋" };

export default function Daten({ oeffne }) {
  const t = useT();
  const [filter, setFilter] = useState("alle");
  const [stand, setStand] = useState(0);
  const eintraege = useMemo(() => sammeln(t), [t, stand]);
  const sichtbar = eintraege.filter((e) => filter === "alle" || e.art === filter);

  const gruppen = [];
  for (const e of sichtbar) {
    const letzte = gruppen[gruppen.length - 1];
    if (letzte && letzte.tag === e.tag) letzte.liste.push(e);
    else gruppen.push({ tag: e.tag, liste: [e] });
  }

  const antippen = (e) => {
    try {
      if (e.art === "zaehlen") {
        localStorage.setItem(OEFFNEN_SCHLUESSEL, JSON.stringify(e.ziel));
        return oeffne("verjuengung");
      }
      if (e.art === "monitoring") {
        const mon = monSpeicher.laden();
        monSpeicher.speichern({ ...mon, aktiv: e.ziel.punkt });
        return oeffne("monitoring");
      }
      if (e.art === "baum") {
        if (e.ziel.aktuell) return oeffne("baum");
        /* Archivierte Messung zurueckholen: die laufende kommt ins Archiv
           (sofern sie etwas enthaelt), die gewaehlte wird die laufende. */
        const archiv = baumSpeicher.archivLaden();
        const gewaehlt = archiv[e.ziel.archiv];
        if (!gewaehlt) return;
        const rest = archiv.filter((_, i) => i !== e.ziel.archiv);
        const aktuell = baumSpeicher.laden();
        const neu = baumSpeicher.hatDaten(aktuell)
          ? [{ zeit: new Date().toISOString(), stand: aktuell }, ...rest]
          : rest;
        baumSpeicher.archivSpeichern(neu);
        baumSpeicher.speichern(gewaehlt.stand);
        setStand((n) => n + 1);
        return oeffne("baum");
      }
    } catch {
      /* Speicher nicht erreichbar - dann bleibt man hier. */
    }
  };

  const chip = (id, text) => (
    <button
      key={id}
      onClick={() => setFilter(id)}
      style={{
        background: filter === id ? farben.unverb : "transparent",
        color: filter === id ? farben.bg : farben.text,
        border: `1px solid ${filter === id ? farben.unverb : farben.line}`,
        borderRadius: 8, padding: "6px 12px", fontSize: 13, cursor: "pointer",
        fontWeight: filter === id ? 700 : 400,
      }}
    >
      {text}
    </button>
  );

  return (
    <div style={{ paddingBottom: 90 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {chip("alle", t("Alle"))}
        {chip("zaehlen", t("Zählen"))}
        {chip("baum", t("Bäume"))}
        {chip("monitoring", t("Monitoring"))}
      </div>

      {!gruppen.length && (
        <div style={{ fontSize: 13, color: farben.muted, padding: "24px 0", textAlign: "center" }}>
          {t("Noch keine Aufnahmen auf diesem Handy.")}
        </div>
      )}

      {gruppen.map((g) => (
        <div key={g.tag} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: farben.muted, marginBottom: 4 }}>
            {g.tag === heute() ? t("Heute") : `${wochentag(g.tag)}, ${zeigeDatum(g.tag)}`}
          </div>
          <div style={{ border: `1px solid ${farben.line}`, borderRadius: 10, overflow: "hidden" }}>
            {g.liste.map((e, i) => (
              <button
                key={`${e.art}-${i}-${e.titel}`}
                onClick={() => antippen(e)}
                style={{
                  width: "100%", display: "grid", gridTemplateColumns: "26px minmax(0,1fr) auto",
                  gap: 8, alignItems: "center", textAlign: "left", background: "transparent",
                  border: "none", borderTop: i ? `1px solid ${farben.line}` : "none",
                  color: farben.text, padding: "10px 10px", cursor: "pointer",
                }}
              >
                <span style={{ fontSize: 16 }}>{ZEICHEN[e.art]}</span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {e.titel}
                  </span>
                  <span style={{ display: "block", fontSize: 11, color: farben.muted }}>{e.dazu}</span>
                </span>
                <span style={{ fontSize: 16, color: farben.muted }}>›</span>
              </button>
            ))}
          </div>
        </div>
      ))}

      <button
        onClick={allesExportieren}
        style={{
          width: "100%", marginTop: 6, background: "transparent", border: `1px solid ${farben.line}`,
          color: farben.text, borderRadius: 10, padding: "12px", fontSize: 14, cursor: "pointer",
        }}
      >
        {t("⤓ Alles sichern (Datei)")}
      </button>
      <div style={{ fontSize: 11, color: farben.muted, marginTop: 6, lineHeight: 1.4 }}>
        {t("Speichert alle Aufnahmen dieses Handys als eine Datei, z. B. vor einem Handywechsel.")}
      </div>
    </div>
  );
}
