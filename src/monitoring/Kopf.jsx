import { useState, useRef, useEffect } from "react";
import { farben } from "../konfiguration.js";
import {
  BAUMARTEN, BZT_LISTE, MISCHUNG, SCHICHTUNG, STRUKTUR, VERBISSZIEL_STUFEN,
  VERTEILUNG, KRONENSCHLUSS, BODENVEGETATION, BODENVEGETATIONSTYP, BODENGARE,
  artNach,
} from "./stammdaten.js";
import {
  probekreisflaeche, zielProfil, aktiverBzt, verjuengungsfreundlich, giltAlsVerlegt,
} from "./berechnung.js";
import { nachUtm33, ausUtm33, entfernung, peilung, himmelsrichtung } from "../werkzeuge/geo.js";
import { Abschnitt, Feld, TextFeld, AuswahlFeld, KnopfWahl, JaNein, beschriftung } from "./Felder.jsx";
import { useT, artName, t, zahlOrt } from "../sprache.js";
import KoordinatenKopieren from "../komponenten/KoordinatenKopieren.jsx";
import GeraetKnopf from "../komponenten/GeraetKnopf.jsx";
import { nk as nkBaustein } from "../werkzeuge/zahlen.js";
import { starteMittelung, MITTEL_ZEIT_MS } from "./mitteln.js";

const nk = (wert, stellen = 1) => nkBaustein(wert, stellen, zahlOrt());

/* Ein errechneter Wert. Nichts hier ist eintippbar - das ist Absicht: was
   die App ausrechnet, soll niemand im Gelaende versehentlich ueberschreiben. */
function AutoFeld({ titel, wert, hinweis }) {
  return (
    <Feld titel={titel} hinweis={hinweis}>
      <div
        style={{
          background: farben.surface,
          border: `1px solid ${farben.line}`,
          borderRadius: 10,
          padding: "10px 11px",
          fontSize: 15,
          color: wert ? farben.text : farben.muted,
          fontWeight: wert ? 600 : 400,
        }}
      >
        {wert || t("— ergibt sich aus den Angaben darüber —")}
      </div>
    </Feld>
  );
}

export default function Kopf({ punkt, aendere, setHinweis }) {
  const t = useT();
  const [gpsLaeuft, setGpsLaeuft] = useState(false);
  const [artOffen, setArtOffen] = useState(false);
  /* Woher die Ist-Position kommt: Handy, Messstab abgetippt oder Messstab
     per Bluetooth. Ein Umschalter statt drei Knoepfen untereinander; die
     Wahl wird geraeteweit gemerkt - wer einen Stab hat, nimmt ihn meist
     immer. */
  const [posQuelle, setPosQuelleRoh] = useState(() => {
    try {
      return localStorage.getItem("monitoring:posQuelle") || "handy";
    } catch {
      return "handy";
    }
  });
  const setPosQuelle = (q) => {
    setPosQuelleRoh(q);
    try {
      localStorage.setItem("monitoring:posQuelle", q);
    } catch {
      /* nicht merken koennen ist egal */
    }
  };
  const [stab, setStab] = useState({ x: "", y: "", genau: "" });
  // Ergebnis des letzten Peilens zum Sollpunkt - bewusst nicht gespeichert,
  // es gilt nur fuer den Augenblick, in dem man dort steht.
  const [peil, setPeil] = useState(null);
  /* Welche Abschnitte offen sind. Bei einem neuen Punkt ist A offen, weil
     dort angefangen wird; danach entscheidet nur der Mensch per Tipp. */
  const [offen, setOffen] = useState(() => ({ A: !punkt.gebiet || !punkt.monitorer }));
  const umschalten = (id) => () => setOffen((alt) => ({ ...alt, [id]: !alt[id] }));

  /* Stand je Abschnitt: wie viele Pflichtangaben noch fehlen. */
  const leer = (w) => w == null || w === "";
  const zaehleOffen = (werte) => werte.filter(leer).length;
  const fehltA = zaehleOffen([
    punkt.gebiet,
    punkt.monitorer,
    punkt.datum,
    punkt.lat,
    aktiverBzt(punkt.bzt, punkt.manZb1, punkt.manZb2),
  ]);
  const fehltB = zaehleOffen([punkt.mix, punkt.schicht, punkt.struktur, punkt.vzZb1, punkt.vzZb2]);
  const b = punkt.beschreibung;
  const fehltC = zaehleOffen([
    b.verteilung,
    b.kronenschluss,
    b.bodenvegetation,
    b.bodengare,
    b.samenbaeume,
    b.randeffekte,
    b.hasenverbiss,
  ]);
  const standVon = (fehlt) =>
    fehlt ? { stand: t("{n} offen", { n: fehlt }), standFarbe: "warn" } : { stand: "✓", standFarbe: "ok" };

  const setzeBeschreibung = (feld) => (wert) =>
    aendere((p) => ({ ...p, beschreibung: { ...p.beschreibung, [feld]: wert } }));
  const setzeReferenz = (feld) => (wert) =>
    aendere((p) => ({ ...p, referenz: { ...p.referenz, [feld]: wert } }));
  const setzeFeld = (feld) => (wert) => aendere((p) => ({ ...p, [feld]: wert }));

  /* Ist-Position: sammelt bis zu 30 s lang Fixe und mittelt sie (mitteln.js).
     Erneutes Tippen waehrend des Mittelns uebernimmt den Stand sofort -
     wer nicht warten will, tippt zweimal und hat den ersten Fix. */
  const [mittel, setMittel] = useState(null);
  const beenden = useRef(null);
  useEffect(() => () => beenden.current?.(), []);
  const orten = () => {
    if (beenden.current) return beenden.current();
    setGpsLaeuft(true);
    setMittel(null);
    beenden.current = starteMittelung({
      beiFix: setMittel,
      fertig: ({ breite, laenge, genauigkeit, anzahl }) => {
        beenden.current = null;
        setGpsLaeuft(false);
        setMittel(null);
        aendere((p) => ({
          ...p,
          lat: breite,
          lon: laenge,
          genauigkeit,
          messungen: anzahl,
          quelle: "geraet",
          verlegt:
            giltAlsVerlegt(p.sollLat, p.sollLon, breite, laenge, p.radius, genauigkeit) ?? p.verlegt,
        }));
      },
      fehler: (grund) => {
        beenden.current = null;
        setGpsLaeuft(false);
        setMittel(null);
        setHinweis(t(grund === "kein-gps" ? "Kein GPS auf diesem Gerät" : "Standort nicht verfügbar"));
      },
    });
  };

  /* Uebernimmt die am Messstab abgelesene Koordinate. Gerechnet wird
     intern in Laenge und Breite, damit Karte, Entfernung und Export
     dieselbe Grundlage haben wie eine Handy-Messung. */
  const stabUebernehmen = () => {
    const x = parseFloat(String(stab.x).replace(",", "."));
    const y = parseFloat(String(stab.y).replace(",", "."));
    const grad = ausUtm33(x, y);
    if (!grad) {
      setHinweis(t("Rechts- und Hochwert prüfen (UTM 33N)"));
      return;
    }
    const genau = parseFloat(String(stab.genau).replace(",", "."));
    aendere((p) => ({
      ...p,
      lat: grad.breite,
      lon: grad.laenge,
      genauigkeit: Number.isFinite(genau) ? genau : null,
      quelle: "stab",
      verlegt:
        giltAlsVerlegt(
          p.sollLat, p.sollLon, grad.breite, grad.laenge,
          p.radius, Number.isFinite(genau) ? genau : 0,
        ) ?? p.verlegt,
    }));
    setStab({ x: "", y: "", genau: "" });
    setHinweis(t("Koordinate vom Messstab übernommen"));
  };

  /* Peilung zum Sollpunkt: einmal messen, Entfernung und Richtung anzeigen.
     Kein Dauerbetrieb - eine laufende Ortung leert im Bestand den Akku,
     ohne genauer zu werden. */
  const peilen = () => {
    if (!navigator.geolocation) {
      setHinweis(t("Kein GPS auf diesem Gerät"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setPeil({
          m: entfernung(pos.coords.latitude, pos.coords.longitude, punkt.sollLat, punkt.sollLon),
          grad: peilung(pos.coords.latitude, pos.coords.longitude, punkt.sollLat, punkt.sollLon),
          genau: pos.coords.accuracy,
        }),
      () => setHinweis(t("Standort nicht verfügbar")),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const utm = punkt.lat != null && punkt.lon != null ? nachUtm33(punkt.lat, punkt.lon) : null;
  const sollUtm =
    punkt.sollLat != null && punkt.sollLon != null ? nachUtm33(punkt.sollLat, punkt.sollLon) : null;
  const abweichung =
    punkt.lat != null && punkt.sollLat != null
      ? {
          m: entfernung(punkt.sollLat, punkt.sollLon, punkt.lat, punkt.lon),
          grad: peilung(punkt.sollLat, punkt.sollLon, punkt.lat, punkt.lon),
        }
      : null;

  const aktive = BAUMARTEN.filter((a) => punkt.arten[a.kuerzel]?.aktiv);
  const offene = BAUMARTEN.filter((a) => !punkt.arten[a.kuerzel]?.aktiv);

  const setzeArt = (kuerzel, wie) =>
    aendere((p) => ({
      ...p,
      arten: { ...p.arten, [kuerzel]: { ...p.arten[kuerzel], ...wie } },
    }));

  return (
    <div>
      <Abschnitt titel={t("A — Allgemeine Aufnahmedaten")} offen={!!offen.A} onUmschalten={umschalten("A")} {...standVon(fehltA)}>
        <Feld titel={t("Name Monitorer/in")}>
          <TextFeld wert={punkt.monitorer} setWert={setzeFeld("monitorer")} platzhalter={t("Vor- und Nachname")} />
        </Feld>
        <Feld titel={t("Untersuchungsgebiet")}>
          <TextFeld wert={punkt.gebiet} setWert={setzeFeld("gebiet")} platzhalter={t("Name des Gebiets eintragen")} />
        </Feld>
        <Feld titel={t("Datum")}>
          <input
            type="date"
            value={punkt.datum ?? ""}
            onChange={(e) => e.target.value && setzeFeld("datum")(e.target.value)}
            style={{
              width: "100%", boxSizing: "border-box", background: farben.surfaceHi,
              border: `1px solid ${farben.line}`, borderRadius: 10, color: farben.text,
              padding: "10px 11px", fontSize: 16, outline: "none",
            }}
          />
        </Feld>

        <div style={{ display: "flex", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Feld titel={t("Probekreis-Radius (m)")}>
              <TextFeld wert={punkt.radius} setWert={setzeFeld("radius")} platzhalter={t("Radius in m")} inputMode="decimal" />
            </Feld>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <AutoFeld
              titel={t("Probekreisfläche (m²)")}
              wert={probekreisflaeche(punkt.radius) ? nk(probekreisflaeche(punkt.radius)) : ""}
            />
          </div>
        </div>

        {/* Sollpunkt anlaufen */}
        {punkt.sollLat != null && (
          <Feld titel={t("Sollpunkt")}>
            <div style={{ fontSize: 12, color: farben.muted, marginBottom: 6, fontVariantNumeric: "tabular-nums" }}>
              {sollUtm ? `X ${nk(sollUtm.x, 2)} · Y ${nk(sollUtm.y, 2)}` : ""}
            </div>
            <button
              onClick={peilen}
              style={{
                width: "100%", background: "transparent", border: `1px solid ${farben.line}`,
                borderRadius: 10, color: farben.text, padding: "12px 11px", fontSize: 14,
                cursor: "pointer", textAlign: "left",
              }}
            >
              {peil
                ? `➤ noch ${nk(peil.m, 0)} m Richtung ${himmelsrichtung(peil.grad)} (${nk(peil.grad, 0)}°)`
                : t("➤ Entfernung und Richtung zum Sollpunkt")}
            </button>
            {peil && (
              <div style={{ fontSize: 10, color: farben.muted, marginTop: 4 }}>
                Vom Handy gemessen, ±{Math.round(peil.genau)} m. Zum Anlaufen reicht das;
                die genaue Lage kommt vom Messstab.
              </div>
            )}
          </Feld>
        )}

        {/* Ist-Position */}
        <Feld titel={t("Ist-Position")}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginBottom: 8 }}>
            {[
              ["handy", t("📍 Handy")],
              ["stab", t("✎ Messstab")],
              ["bt", t("📶 Bluetooth")],
            ].map(([id, text]) => (
              <button
                key={id}
                onClick={() => setPosQuelle(id)}
                aria-pressed={posQuelle === id}
                style={{
                  background: posQuelle === id ? farben.unverb : "transparent",
                  border: `1px solid ${posQuelle === id ? farben.unverb : farben.line}`,
                  color: posQuelle === id ? farben.bg : farben.muted,
                  borderRadius: 10, padding: "9px 2px", fontSize: 13, cursor: "pointer",
                  fontWeight: posQuelle === id ? 700 : 400, whiteSpace: "nowrap",
                }}
              >
                {text}
              </button>
            ))}
          </div>
          {posQuelle === "handy" && (
            <button
              onClick={orten}
              style={{
                width: "100%", background: farben.surfaceHi, border: `1px solid ${farben.line}`,
                borderRadius: 10, color: farben.text, padding: "13px 11px", fontSize: 15,
                cursor: "pointer", textAlign: "left",
                whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }}
            >
              {gpsLaeuft
                ? mittel
                  ? `📍 ${t("Mitteln")} ${mittel.sekunden}/${MITTEL_ZEIT_MS / 1000} s · ±${nk(mittel.genauigkeit, 1)} m`
                  : t("📍 Position wird gesucht …")
                : punkt.lat != null
                  ? `📍 ${punkt.lat.toFixed(6)}, ${punkt.lon.toFixed(6)}` +
                    (punkt.genauigkeit != null ? `  ±${nk(punkt.genauigkeit, 2)} m` : "")
                  : t("📍 Mit dem Handy erfassen")}
            </button>
          )}


          {/* Der Messstab liefert Zentimeter, das Handy Meter. Wer den Stab
              dabei hat, traegt dessen Rechts- und Hochwert hier ein - dann
              steht in den Daten die genaue Lage und nicht die ungefaehre. */}
          {posQuelle === "stab" && (
            <div style={{ border: `1px solid ${farben.line}`, borderRadius: 10, padding: 10 }}>
              <div style={{ ...beschriftung, marginBottom: 6 }}>{t("Vom Messstab (UTM 33N)")}</div>
              <div style={{ display: "flex", gap: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TextFeld wert={stab.x} setWert={(w) => setStab((a) => ({ ...a, x: w }))} platzhalter={t("Rechtswert")} inputMode="decimal" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TextFeld wert={stab.y} setWert={(w) => setStab((a) => ({ ...a, y: w }))} platzhalter={t("Hochwert")} inputMode="decimal" />
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TextFeld wert={stab.genau} setWert={(w) => setStab((a) => ({ ...a, genau: w }))} platzhalter={t("Genauigkeit m")} inputMode="decimal" />
                </div>
                <button onClick={stabUebernehmen} style={{
                  flex: 1, background: farben.unverb, border: "none", color: farben.bg,
                  borderRadius: 10, padding: "10px 0", fontSize: 14, fontWeight: 700, cursor: "pointer",
                }}>
                  {t("Übernehmen")}
                </button>
              </div>
            </div>
          )}

          {/* Messstab per Bluetooth: liefert der Stab NMEA (GGA), wird die
              Position direkt uebernommen - ohne Abtippen. */}
          {posQuelle === "bt" && (
          <GeraetKnopf
            art="position"
            gross
            text={t("📶 Position vom Messstab per Bluetooth")}
            onWert={({ breite, laenge, genauigkeit }) =>
              aendere((p) => ({
                ...p,
                lat: breite,
                lon: laenge,
                genauigkeit,
                messungen: 1,
                quelle: "stab",
                verlegt:
                  giltAlsVerlegt(p.sollLat, p.sollLon, breite, laenge, p.radius, genauigkeit) ?? p.verlegt,
              }))
            }
          />
          )}

          {utm && (
            <div style={{ marginTop: 6 }}>
              <KoordinatenKopieren breite={punkt.lat} laenge={punkt.lon} />
              <div style={{ fontSize: 10, color: farben.muted }}>
                {punkt.quelle === "stab" ? t("vom Messstab") : punkt.quelle === "geraet"
                  ? t("vom Handy") + (punkt.messungen > 1 ? ` · ${t("Mittel aus")} ${punkt.messungen} ${t("Messungen")}` : "")
                  : ""}
              </div>
            </div>
          )}

          {abweichung && (
            <div style={{ fontSize: 11, color: punkt.verlegt ? farben.verb : farben.muted, marginTop: 6 }}>
              {nk(abweichung.m, 1)} m {himmelsrichtung(abweichung.grad)} vom Sollpunkt
              {punkt.verlegt ? ` · ${t("als verlegt vermerkt")}` : ""}
            </div>
          )}
          {punkt.lat != null && (
            <button
              onClick={() => aendere((p) => ({ ...p, verlegt: !p.verlegt }))}
              style={{
                marginTop: 6, background: "transparent", border: `1px solid ${farben.line}`,
                color: farben.muted, borderRadius: 8, padding: "6px 10px", fontSize: 12, cursor: "pointer",
              }}
            >
              {punkt.verlegt ? t("✓ als verlegt vermerkt") : t("Punkt als verlegt vermerken")}
            </button>
          )}
        </Feld>

        <Feld titel={t("Hauptbestand / BZT")}>
          <AuswahlFeld wert={punkt.bzt} setWert={setzeFeld("bzt")} werte={BZT_LISTE} />
        </Feld>
        <div style={{ display: "flex", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Feld titel={t("Man. ZB1")}>
              <AuswahlFeld wert={punkt.manZb1} setWert={setzeFeld("manZb1")} werte={BAUMARTEN.map((a) => a.kuerzel)} leerText="—" />
            </Feld>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Feld titel={t("Man. ZB2")}>
              <AuswahlFeld wert={punkt.manZb2} setWert={setzeFeld("manZb2")} werte={BAUMARTEN.map((a) => a.kuerzel)} leerText="—" />
            </Feld>
          </div>
        </div>
        <AutoFeld
          titel={t("► Aktiver BZT")}
          wert={aktiverBzt(punkt.bzt, punkt.manZb1, punkt.manZb2)}
          hinweis={t("Eine manuelle Zielbaumart überschreibt den Standard-BZT.")}
        />
      </Abschnitt>

      <Abschnitt
        offen={!!offen.R}
        onUmschalten={umschalten("R")}
        wozu={t("Wozu: damit man den Punkt nächstes Mal wiederfindet. Abstand geht auch per Vertex.")}
        stand={punkt.referenz.art ? "✓" : t("freiwillig")}
        standFarbe={punkt.referenz.art ? "ok" : undefined}
        titel={t("Referenzbaum zur Punktverortung")}
        hinweis={t("Kein geeigneter Referenzbaum vorhanden? Unter „Bemerkungen“ vermerken.")}
      >
        <Feld titel={t("Baumart")}>
          <AuswahlFeld wert={punkt.referenz.art} setWert={setzeReferenz("art")} werte={BAUMARTEN.map((a) => a.name)} />
        </Feld>
        <div style={{ display: "flex", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Feld titel={t("BHD (cm)")}>
              <TextFeld wert={punkt.referenz.bhd} setWert={setzeReferenz("bhd")} platzhalter={t("BHD in cm")} inputMode="decimal" />
            </Feld>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Feld titel={t("Winkel (gon)")} hinweis="0–400">
              <TextFeld wert={punkt.referenz.winkel} setWert={setzeReferenz("winkel")} platzhalter={t("Winkel in gon")} inputMode="decimal" />
            </Feld>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Feld titel={t("Abstand (m)")}>
              <TextFeld wert={punkt.referenz.abstand} setWert={setzeReferenz("abstand")} platzhalter={t("Abstand in m")} inputMode="decimal" />
            </Feld>
          </div>
        </div>
        <GeraetKnopf
          art="distanz"
          text={t("📶 Abstand vom Vertex übernehmen")}
          onWert={({ m, gon }) => {
            const komma = (x, n) => String(Math.round(x * 10 ** n) / 10 ** n).replace(".", ",");
            setzeReferenz("abstand")(komma(m, 1));
            if (gon != null) setzeReferenz("winkel")(komma(gon, 0));
          }}
        />
      </Abschnitt>

      <Abschnitt
        offen={!!offen.B}
        onUmschalten={umschalten("B")}
        {...standVon(fehltB)}
        titel={t("B — Ziel-Profil & Verbissziel")}
        hinweis={t("VZ1 tolerierbar · VZ2 kritisch · VZ3 nicht akzeptabel")}
      >
        <Feld titel={t("Ziel-Mischung")}>
          <AuswahlFeld wert={punkt.mix} setWert={setzeFeld("mix")} werte={MISCHUNG} />
        </Feld>
        <Feld titel={t("Ziel-Schichtung")}>
          <AuswahlFeld wert={punkt.schicht} setWert={setzeFeld("schicht")} werte={SCHICHTUNG} />
        </Feld>
        <Feld titel={t("Ziel-Struktur horizontal")}>
          <AuswahlFeld wert={punkt.struktur} setWert={setzeFeld("struktur")} werte={STRUKTUR} />
        </Feld>
        <AutoFeld titel={t("Ziel-Profil")} wert={zielProfil(punkt.mix, punkt.schicht, punkt.struktur)} />

        <Feld titel={t("Verbissziel ZB1 (Haupt-Zielbaumart)")} hinweis={t("VZ1 ≤ 20 % · VZ2 ≤ 35 %")}>
          <KnopfWahl wert={punkt.vzZb1} setWert={setzeFeld("vzZb1")} werte={VERBISSZIEL_STUFEN} spalten={3} />
        </Feld>
        <Feld titel={t("Verbissziel ZB2 (Struktur-/Nebenbaumart)")} hinweis={t("VZ1 ≤ 25 % · VZ2 ≤ 40 %")}>
          <KnopfWahl wert={punkt.vzZb2} setWert={setzeFeld("vzZb2")} werte={VERBISSZIEL_STUFEN} spalten={3} />
        </Feld>
      </Abschnitt>

      <Abschnitt titel={t("C — Bestandesbeschreibung")} offen={!!offen.C} onUmschalten={umschalten("C")} {...standVon(fehltC)}>
        <Feld titel={t("Verjüngungsverteilung")}>
          <KnopfWahl wert={punkt.beschreibung.verteilung} setWert={setzeBeschreibung("verteilung")} werte={VERTEILUNG} spalten={2} />
        </Feld>
        <Feld titel={t("Kronenschluss")}>
          <KnopfWahl wert={punkt.beschreibung.kronenschluss} setWert={setzeBeschreibung("kronenschluss")} werte={KRONENSCHLUSS} spalten={2} />
        </Feld>
        <Feld titel={t("Bodenvegetation")}>
          <KnopfWahl wert={punkt.beschreibung.bodenvegetation} setWert={setzeBeschreibung("bodenvegetation")} werte={BODENVEGETATION} spalten={4} />
        </Feld>
        <Feld titel={t("Bodenvegetationstyp")} hinweis={t("Bis zu drei Angaben.")}>
          <div style={{ display: "flex", gap: 6 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ flex: 1, minWidth: 0 }}>
                <AuswahlFeld
                  wert={punkt.beschreibung.bvTyp[i] ?? ""}
                  setWert={(w) =>
                    aendere((p) => {
                      const bvTyp = [...p.beschreibung.bvTyp];
                      bvTyp[i] = w;
                      return { ...p, beschreibung: { ...p.beschreibung, bvTyp } };
                    })
                  }
                  werte={BODENVEGETATIONSTYP}
                  leerText="—"
                />
              </div>
            ))}
          </div>
        </Feld>
        <Feld titel={t("Bodengare")}>
          <KnopfWahl wert={punkt.beschreibung.bodengare} setWert={setzeBeschreibung("bodengare")} werte={BODENGARE} spalten={3} />
        </Feld>
        <Feld titel={t("Samenbäume vorhanden")}>
          <JaNein wert={punkt.beschreibung.samenbaeume} setWert={setzeBeschreibung("samenbaeume")} />
        </Feld>
        <Feld titel={t("Randeffekte")}>
          <JaNein wert={punkt.beschreibung.randeffekte} setWert={setzeBeschreibung("randeffekte")} />
        </Feld>
        <Feld titel={t("Hasenverbiss signifikant")} hinweis={t("Erkennbar am glatten Schrägschnitt.")}>
          <JaNein wert={punkt.beschreibung.hasenverbiss} setWert={setzeBeschreibung("hasenverbiss")} />
        </Feld>
        <Feld titel={t("Zäune / Weisergatter")}>
          <JaNein wert={punkt.beschreibung.zaeune} setWert={setzeBeschreibung("zaeune")} />
        </Feld>
        <Feld titel={t("Bemerkungen")}>
          <TextFeld wert={punkt.beschreibung.bemerkungen} setWert={setzeBeschreibung("bemerkungen")} platzhalter={t("Besondere Beobachtungen")} mehrzeilig />
        </Feld>
        <AutoFeld
          titel={t("Verjüngungsfreundlich")}
          wert={verjuengungsfreundlich(punkt.beschreibung)}
          hinweis={t("Aus Kronenschluss, Bodenvegetation, Bodengare, Samenbäumen, Randeffekten und Hasenverbiss.")}
        />
      </Abschnitt>

      <Abschnitt
        offen={!!offen.D}
        onUmschalten={umschalten("D")}
        stand={t("{n} aktiv", { n: aktive.length })}
        titel={t("D — Zielbaumarten")}
        hinweis={t("Nur aktive Baumarten stehen bei der Pflanzenaufnahme zur Wahl. ZB1 = Haupt-Zielbaumart, ZB2 = Struktur-/Nebenbaumart, BW = Begleiter.")}
      >
        {aktive.map((a) => (
          <div
            key={a.kuerzel}
            style={{
              display: "flex", alignItems: "center", gap: 8, marginBottom: 8,
              background: farben.surface, borderRadius: 10, padding: "8px 10px",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{artName(a.name)}</div>
              <div style={{ fontSize: 10, color: farben.muted }}>
                {a.kuerzel} · {t(a.typ)}
              </div>
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              {["ZB1", "ZB2", "BW"].map((r) => {
                const gewaehlt = punkt.arten[a.kuerzel]?.rolle === r;
                return (
                  <button
                    key={r}
                    onClick={() => setzeArt(a.kuerzel, { rolle: r })}
                    style={{
                      background: gewaehlt ? farben.unverb : "transparent",
                      border: `1px solid ${gewaehlt ? farben.unverb : farben.line}`,
                      color: gewaehlt ? farben.bg : farben.muted,
                      borderRadius: 8, padding: "10px 9px", fontSize: 12,
                      fontWeight: gewaehlt ? 700 : 400, cursor: "pointer",
                    }}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setzeArt(a.kuerzel, { aktiv: false })}
              aria-label={t("{art} deaktivieren", { art: artName(a.name) })}
              style={{
                background: "none", border: "none", color: farben.muted,
                fontSize: 18, cursor: "pointer", padding: "6px 8px",
              }}
            >
              ×
            </button>
          </div>
        ))}

        {!aktive.length && (
          <div style={{ fontSize: 12, color: farben.verb, marginBottom: 8 }}>
            {t(
              "Noch keine Baumart aktiv — ohne aktive Baumart lässt sich keine Pflanze aufnehmen.",
            )}
          </div>
        )}

        {artOffen ? (
          <AuswahlFeld
            wert=""
            setWert={(k) => {
              if (k) setzeArt(k, { aktiv: true });
              setArtOffen(false);
            }}
            werte={offene.map((a) => ({ wert: a.kuerzel, text: artName(a.name) }))}
            leerText={t("— Baumart wählen —")}
          />
        ) : (
          <button
            onClick={() => setArtOffen(true)}
            style={{
              width: "100%", background: "transparent", border: `1px dashed ${farben.line}`,
              color: farben.muted, borderRadius: 10, padding: "11px 0", fontSize: 13, cursor: "pointer",
            }}
          >
            + {t("Baumart aktivieren")}
          </button>
        )}
      </Abschnitt>

      {/* Am Ende des Kopfs, wo man nach dem letzten Abschnitt ankommt.
          Bewusst keine Sperre bei fehlenden Angaben - siehe Auswertung. */}
      <button
        onClick={() => aendere((p) => ({ ...p, abgeschlossen: !p.abgeschlossen }))}
        style={{
          width: "100%",
          marginTop: 8,
          background: punkt.abgeschlossen ? "transparent" : farben.unverb,
          border: `1px solid ${farben.unverb}`,
          color: punkt.abgeschlossen ? farben.unverb : farben.bg,
          borderRadius: 12,
          padding: "15px 0",
          fontSize: 15,
          fontWeight: 700,
          cursor: "pointer",
          WebkitTapHighlightColor: "transparent",
        }}
      >
        {punkt.abgeschlossen ? t("✓ Punkt abgeschlossen") : t("Punkt abschließen")}
      </button>
    </div>
  );
}
