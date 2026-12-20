import { useState, useEffect } from "react";
import { farben } from "./konfiguration.js";
import { SPRACHEN, setzeSprache, spracheLaden, useT } from "./sprache.js";
import {
  einstellungenLaden,
  setzeEinstellung,
  useEinstellungen,
  useWachhalten,
} from "./einstellungen.js";
import { stups, stupsMoeglich } from "./stups.js";
import Verjuengung from "./Verjuengung.jsx";
import Baummessung from "./Baummessung.jsx";
import Monitoring from "./Monitoring.jsx";
import Daten from "./Daten.jsx";
import Anleitung from "./komponenten/Anleitung.jsx";
import BluetoothTest from "./komponenten/BluetoothTest.jsx";
import InstallHinweis from "./komponenten/InstallHinweis.jsx";

/* Rahmen um die beiden Seiten.

   Die Seiten sind voneinander unabhaengig: eigene Zustaende, eigene
   Speicherplaetze, keine gemeinsamen Daten. Der Rahmen merkt sich nur, welche
   zuletzt offen war, damit ein Neustart (etwa nach einem Update) nicht
   mitten in der Arbeit auf die andere Seite springt. */
const SEITE_SCHLUESSEL = "app:seite";

/* Welche Bereiche oben stehen, je Handy gemerkt: Nicht jeder braucht alle
   drei. Ausgeblendet heisst nur nicht angezeigt - die Daten bleiben. */
const BEREICHE_SCHLUESSEL = "app:bereiche";
const DATEN_GESEHEN = "app:bereiche-daten";
const ALLE_BEREICHE = ["verjuengung", "baum", "monitoring", "daten"];
const ZEICHEN = { verjuengung: "🌱", baum: "🌲", monitoring: "📋", daten: "🗂" };

function bereicheLaden() {
  try {
    const gemerkt = JSON.parse(localStorage.getItem(BEREICHE_SCHLUESSEL));
    const gueltig = Array.isArray(gemerkt) ? gemerkt.filter((b) => ALLE_BEREICHE.includes(b)) : [];
    /* „Daten“ kam spaeter dazu: Wer seine Bereiche gemerkt hat, bevor es
       ihn gab, bekommt ihn einmal dazu - ausgeblendet hat er ihn ja nie. */
    if (gueltig.length && !localStorage.getItem(DATEN_GESEHEN)) {
      localStorage.setItem(DATEN_GESEHEN, "1");
      if (!gueltig.includes("daten")) gueltig.push("daten");
    }
    if (gueltig.length) return gueltig;
  } catch {
    // Nichts oder Unlesbares gemerkt: alle zeigen.
  }
  return ALLE_BEREICHE;
}

export default function App() {
  const t = useT();
  const [seite, setSeite] = useState("verjuengung");
  const [sprache, setSprache] = useState("de");
  const [einstellungenOffen, setEinstellungenOffen] = useState(false);
  const [anleitungOffen, setAnleitungOffen] = useState(false);
  const [bereiche, setBereiche] = useState(bereicheLaden);
  /* Was die Probe ergeben hat. Nicht gespeichert - sie gilt fuer den
     Augenblick, in dem jemand danebensteht und hinspuert. */
  const [probe, setProbe] = useState("");
  const einstellungen = useEinstellungen();
  useWachhalten(einstellungen.wach);

  useEffect(() => {
    setSprache(spracheLaden());
    einstellungenLaden();
  }, []);

  useEffect(() => {
    try {
      const gemerkt = localStorage.getItem(SEITE_SCHLUESSEL);
      if (ALLE_BEREICHE.includes(gemerkt)) setSeite(gemerkt);
    } catch {
      // Ohne gemerkte Seite faengt die App bei der Verjuengungsaufnahme an.
    }
  }, []);

  const wechseln = (ziel) => {
    setSeite(ziel);
    try {
      localStorage.setItem(SEITE_SCHLUESSEL, ziel);
    } catch {
      // Nicht merken zu koennen ist kein Grund, den Wechsel zu verweigern.
    }
  };

  /* Bereich ein- oder ausblenden. Der letzte bleibt stehen - ohne Bereich
     waere die App leer. Steht man gerade im ausgeblendeten, geht es zum
     ersten verbliebenen. */
  const bereichUmschalten = (id) => {
    const neu = bereiche.includes(id)
      ? bereiche.filter((b) => b !== id)
      : ALLE_BEREICHE.filter((b) => b === id || bereiche.includes(b));
    if (!neu.length) return;
    setBereiche(neu);
    try {
      localStorage.setItem(BEREICHE_SCHLUESSEL, JSON.stringify(neu));
    } catch {
      // Nicht merken zu koennen ist kein Grund, es nicht umzuschalten.
    }
    if (!neu.includes(seite)) wechseln(neu[0]);
  };

  useEffect(() => {
    if (!bereiche.includes(seite)) setSeite(bereiche[0]);
  }, [bereiche, seite]);

  const bereichName = {
    verjuengung: t("Zählen"),
    baum: t("Baummessung"),
    monitoring: t("Monitoring"),
    daten: t("Daten"),
  };
  const kurzName = { verjuengung: t("Zählen"), baum: t("Bäume"), monitoring: t("Monitoring"), daten: t("Daten") };

  /* Runde Knoepfe statt Reiter: Sie lassen sich ausblenden, ohne dass die
     uebrigen breiter werden und die Zeile anders aussieht. Feste Breite,
     damit beim Umschalten nichts verrutscht. */
  const reiter = (ziel) => {
    const aktiv = seite === ziel;
    return (
      <button
        key={ziel}
        onClick={() => wechseln(ziel)}
        aria-pressed={aktiv}
        aria-label={bereichName[ziel]}
        style={{
          width: 62,
          flex: "0 0 auto",
          background: "transparent",
          border: "none",
          padding: "8px 0 6px",
          color: aktiv ? farben.text : farben.muted,
          cursor: "pointer",
          WebkitTapHighlightColor: "transparent",
        }}
      >
        <div
          style={{
            width: 44,
            height: 44,
            margin: "0 auto",
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 20,
            boxSizing: "border-box",
            background: aktiv ? farben.surfaceHi : farben.surface,
            border: `2px solid ${aktiv ? farben.unverb : farben.line}`,
          }}
        >
          {ZEICHEN[ziel]}
        </div>
        <div
          style={{
            fontSize: 11,
            marginTop: 3,
            fontWeight: aktiv ? 700 : 400,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {kurzName[ziel]}
        </div>
      </button>
    );
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: farben.bg,
        fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
      }}
    >
      <div
        className="no-print"
        style={{
          display: "flex",
          maxWidth: 560,
          margin: "0 auto",
          borderBottom: `1px solid ${farben.line}`,
        }}
      >
        <div style={{ display: "flex", gap: 2, paddingLeft: 8, flex: 1, minWidth: 0 }}>
          {ALLE_BEREICHE.filter((b) => bereiche.includes(b)).map(reiter)}
        </div>

        {/* Sprachwahl und Einstellungen. Klein und rechts aussen: beide
            werden einmal eingestellt und danach nie wieder angetippt -
            sie sollen nicht so breit sein wie ein Arbeitsbereich. */}
        {/* Ohne Innenabstand rechts: Bei 320 px stand die Gruppe sonst
            genau einen Pixel ueber dem Bildschirmrand. */}
        <div style={{ display: "flex", alignItems: "center" }}>
          {SPRACHEN.map((s) => (
            <button
              key={s.kuerzel}
              onClick={() => {
                setzeSprache(s.kuerzel);
                setSprache(s.kuerzel);
              }}
              aria-label={s.name}
              aria-pressed={sprache === s.kuerzel}
              style={{
                background: "transparent",
                border: "none",
                color: sprache === s.kuerzel ? farben.unverb : farben.muted,
                fontWeight: sprache === s.kuerzel ? 700 : 400,
                fontSize: 12,
                padding: "12px 5px",
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
              }}
            >
              {s.kuerzel.toUpperCase()}
            </button>
          ))}
          <button
            onClick={() => {
              setAnleitungOffen((o) => !o);
              setEinstellungenOffen(false);
            }}
            aria-label={t("Anleitung")}
            aria-pressed={anleitungOffen}
            style={{
              background: "transparent",
              border: "none",
              color: anleitungOffen ? farben.text : farben.muted,
              fontSize: 15,
              fontWeight: 700,
              padding: "12px 5px",
              cursor: "pointer",
              WebkitTapHighlightColor: "transparent",
            }}
          >
            ?
          </button>
          <button
            onClick={() => {
              setEinstellungenOffen((o) => !o);
              setAnleitungOffen(false);
            }}
            aria-label={t("Einstellungen")}
            aria-pressed={einstellungenOffen}
            style={{
              background: "transparent",
              border: "none",
              color: einstellungenOffen ? farben.text : farben.muted,
              fontSize: 15,
              padding: "12px 6px",
              cursor: "pointer",
              WebkitTapHighlightColor: "transparent",
            }}
          >
            ⚙
          </button>
        </div>
      </div>

      {/* Zwei Schalter fuers Geraet, nicht fuer die Aufnahme. Zugeklappt,
          weil sie einmal gesetzt und dann vergessen werden. */}
      {einstellungenOffen && (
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
          <div style={{ fontSize: 10, color: farben.muted, letterSpacing: 0.6, marginBottom: 2 }}>
            {t("BEREICHE OBEN")}
          </div>
          {ALLE_BEREICHE.map((id) => {
            const an = bereiche.includes(id);
            const letzter = an && bereiche.length === 1;
            return (
              <button
                key={id}
                onClick={() => bereichUmschalten(id)}
                role="switch"
                aria-checked={an}
                disabled={letzter}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  background: "transparent",
                  border: "none",
                  color: farben.text,
                  padding: "8px 0",
                  cursor: letzter ? "default" : "pointer",
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    width: 26,
                    height: 26,
                    flex: "0 0 auto",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 8,
                    border: `1px solid ${an ? farben.unverb : farben.line}`,
                    background: an ? farben.unverb : "transparent",
                    color: farben.bg,
                    fontSize: 15,
                    fontWeight: 700,
                  }}
                >
                  {an ? "✓" : ""}
                </div>
                <div style={{ fontSize: 14 }}>
                  {ZEICHEN[id]} {bereichName[id]}
                </div>
              </button>
            );
          })}
          <div
            style={{
              fontSize: 11,
              color: farben.muted,
              lineHeight: 1.4,
              margin: "2px 0 10px",
              paddingBottom: 10,
              borderBottom: `1px solid ${farben.line}`,
            }}
          >
            {t("Ausgeblendete Bereiche behalten ihre Daten.")}
          </div>
          {[
            {
              name: "wach",
              titel: t("Bildschirm wachhalten"),
              dazu: t("Solange die App offen ist. Kostet Akku."),
            },
            {
              name: "stups",
              titel: t("Stups beim Zählen"),
              dazu: t("Kurzes Ticken, wenn eine Pflanze gezählt ist."),
              probe: true,
            },
            {
              name: "ton",
              titel: t("Klick-Ton dazu"),
              dazu: t("Für Handys, die bei Webseiten nicht vibrieren. Lautstärke = Medien."),
            },
          ].map((s) => {
            const an = einstellungen[s.name];
            return (
              <button
                key={s.name}
                onClick={() => setzeEinstellung(s.name, !an)}
                role="switch"
                aria-checked={an}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  background: "transparent",
                  border: "none",
                  color: farben.text,
                  padding: "10px 0",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                {/* Ein Haken statt eines Schiebers: Er ist auch im
                    Gegenlicht eindeutig, und er braucht keine Animation. */}
                <div
                  style={{
                    width: 26,
                    height: 26,
                    flex: "0 0 auto",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 8,
                    border: `1px solid ${an ? farben.unverb : farben.line}`,
                    background: an ? farben.unverb : "transparent",
                    color: farben.bg,
                    fontSize: 15,
                    fontWeight: 700,
                  }}
                >
                  {an ? "✓" : ""}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14 }}>{s.titel}</div>
                  <div style={{ fontSize: 11, color: farben.muted, lineHeight: 1.4 }}>
                    {s.dazu}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Die Probe.

              Ein ausbleibender Stups hat zwei ganz verschiedene Ursachen,
              und von aussen sieht man ihnen nichts an: Entweder kennt das
              Geraet keine Vibration, oder das System unterdrueckt sie
              (Vibration bei Beruehrung aus, Energiesparmodus). Das erste
              kann die App beantworten, das zweite nur der Mensch davor -
              also sagt sie, was sie getan hat, und wo man weitersucht. */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, paddingTop: 2 }}>
            <button
              onClick={() => {
                if (!stupsMoeglich()) {
                  stups(400); // Ton bzw. iPhone-Haptik kommen trotzdem
                  setProbe(t("Dieses Gerät kennt keine Vibration."));
                  return;
                }
                setProbe(
                  // Probe bewusst lang (0,4 s): ist selbst das nicht zu spueren,
                  // liegt es am Geraet/System und nicht an der Impulslaenge.
                  stups(400)
                    ? t(
                        "Gesendet. War nichts zu spüren, ist die Vibration beim Berühren in den Einstellungen des Handys aus – oder der Energiesparmodus an.",
                      )
                    : t("Das Gerät hat die Vibration abgelehnt."),
                );
              }}
              style={{
                background: "transparent",
                border: `1px solid ${farben.line}`,
                color: farben.text,
                borderRadius: 10,
                padding: "10px 16px",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              {t("Probe")}
            </button>
            {probe && (
              <div style={{ fontSize: 11, color: farben.muted, lineHeight: 1.4, minWidth: 0 }}>
                {probe}
              </div>
            )}
          </div>
          <BluetoothTest />
        </div>
      )}

      {anleitungOffen && (
        <Anleitung
          seite={seite}
          titel={
            { verjuengung: t("Zählen"), baum: t("Baummessung"), monitoring: t("Monitoring"), daten: t("Daten") }[
              seite
            ]
          }
          onSchliessen={() => setAnleitungOffen(false)}
        />
      )}

      {seite === "verjuengung" && <Verjuengung />}
      {seite === "baum" && <Baummessung />}
      {seite === "monitoring" && <Monitoring />}
      {seite === "daten" && <Daten oeffne={wechseln} />}
      <InstallHinweis />
    </div>
  );
}
