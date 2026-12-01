import { useMemo, useState } from "react";
import { farben } from "./konfiguration.js";
import { useT } from "./sprache.js";
import { zeigeDatum, wochentag } from "./datum.js";
import { ladeAlles, heute, blattSchluessel } from "./speicher.js";
import { SPEICHER_SCHLUESSEL } from "./konfiguration.js";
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

/* Loeschen: nur auf diesem Handy. Was schon in der Datenbank liegt,
   bleibt dort - die Zahlen anderer Personen haengen nicht an diesem Geraet. */
function loeschen(liste) {
  const zaehl = liste.filter((e) => e.art === "zaehlen");
  if (zaehl.length) {
    const roh = JSON.parse(localStorage.getItem(SPEICHER_SCHLUESSEL) ?? "null");
    if (roh?.blaetter) {
      for (const e of zaehl) delete roh.blaetter[blattSchluessel(e.ziel.trupp, e.ziel.datum, e.ziel.abteilung)];
      localStorage.setItem(SPEICHER_SCHLUESSEL, JSON.stringify(roh));
    }
  }
  const baeume = liste.filter((e) => e.art === "baum");
  if (baeume.some((e) => e.ziel.aktuell)) {
    const aktuell = baumSpeicher.laden();
    baumSpeicher.speichern(baumSpeicher.neueAufnahme(aktuell, ""));
    baumSpeicher.vorigeWeg();
  }
  const weg = new Set(baeume.filter((e) => e.ziel.archiv != null).map((e) => e.ziel.archiv));
  if (weg.size) baumSpeicher.archivSpeichern(baumSpeicher.archivLaden().filter((_, i) => !weg.has(i)));
  const punkte = new Set(liste.filter((e) => e.art === "monitoring").map((e) => e.ziel.punkt));
  if (punkte.size) {
    const mon = monSpeicher.laden();
    const rest = mon.punkte.filter((_, i) => !punkte.has(i));
    monSpeicher.speichern(
      rest.length ? { ...mon, punkte: rest, aktiv: Math.min(mon.aktiv ?? 0, rest.length - 1) } : monSpeicher.leererStand(),
    );
  }
}

const ZEICHEN = { zaehlen: "🌱", baum: "🌲", monitoring: "📋" };

export default function Daten({ oeffne }) {
  const t = useT();
  const [filter, setFilter] = useState("alle");
  const [stand, setStand] = useState(0);
  const [waehlen, setWaehlen] = useState(false);
  const [gewaehlt, setGewaehlt] = useState(() => new Set());
  const [frage, setFrage] = useState(false);
  const idVon = (e) => `${e.art}|${JSON.stringify(e.ziel)}`;
  const eintraege = useMemo(() => sammeln(t), [t, stand]);
  const sichtbar = eintraege.filter((e) => filter === "alle" || e.art === filter);

  const gruppen = [];
  for (const e of sichtbar) {
    const letzte = gruppen[gruppen.length - 1];
    if (letzte && letzte.tag === e.tag) letzte.liste.push(e);
    else gruppen.push({ tag: e.tag, liste: [e] });
  }

  const antippen = (e) => {
    if (waehlen) {
      setFrage(false);
      setGewaehlt((alt) => {
        const neu = new Set(alt);
        const id = idVon(e);
        neu.has(id) ? neu.delete(id) : neu.add(id);
        return neu;
      });
      return;
    }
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
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
        {chip("alle", t("Alle"))}
        {chip("zaehlen", t("Zählen"))}
        {chip("baum", t("Bäume"))}
        {chip("monitoring", t("Monitoring"))}
      </div>
      {/* Eigene Zeile mit fester Hoehe: neben den Filtern passte „Fertig“,
          „Auswählen“ aber nicht - die Liste sprang beim Umschalten. */}
      <div style={{ display: "flex", justifyContent: "flex-end", height: 30, marginBottom: 4 }}>
        <button
          onClick={() => {
            setWaehlen((w) => !w);
            setGewaehlt(new Set());
            setFrage(false);
          }}
          style={{
            background: "transparent", border: "none",
            color: waehlen ? farben.unverb : farben.muted, fontSize: 13, padding: "6px 4px", cursor: "pointer",
          }}
        >
          {waehlen ? t("Fertig") : t("Auswählen")}
        </button>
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
                <span style={{ fontSize: 16, color: farben.muted, width: 22, textAlign: "center" }}>
                  {waehlen ? (gewaehlt.has(idVon(e)) ? "☑" : "☐") : "›"}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}

      {waehlen ? (
        <div>
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button
              onClick={() => setGewaehlt(new Set(sichtbar.map(idVon)))}
              style={{
                flex: 1, background: "transparent", border: `1px solid ${farben.line}`,
                color: farben.text, borderRadius: 10, padding: "12px", fontSize: 14, cursor: "pointer",
              }}
            >
              {t("Alle wählen")}
            </button>
            <button
              onClick={() => {
                if (!gewaehlt.size) return;
                if (!frage) return setFrage(true);
                loeschen(eintraege.filter((e) => gewaehlt.has(idVon(e))));
                setGewaehlt(new Set());
                setFrage(false);
                setWaehlen(false);
                setStand((n) => n + 1);
              }}
              style={{
                flex: 1, background: frage ? farben.verb : "transparent",
                border: `1px solid ${farben.verb}`, color: frage ? farben.bg : farben.verb,
                borderRadius: 10, padding: "12px", fontSize: 14, cursor: "pointer", fontWeight: frage ? 700 : 400,
              }}
            >
              {frage
                ? t("Wirklich löschen ({n})", { n: gewaehlt.size })
                : t("🗑 Löschen ({n})", { n: gewaehlt.size })}
            </button>
          </div>
          <div style={{ fontSize: 11, color: farben.muted, marginTop: 6, lineHeight: 1.4 }}>
            {t("Löscht nur auf diesem Handy. Was schon in der Datenbank ist, bleibt dort.")}
          </div>
        </div>
      ) : (
      <>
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
      </>
      )}
    </div>
  );
}
