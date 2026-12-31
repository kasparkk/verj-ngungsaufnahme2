import { useEffect, useState } from "react";
import { farben } from "../konfiguration.js";
import Hoehenmesser from "./Hoehenmesser.jsx";
import { zahl, volumen, auswerten, formzahlFuer, flaechenGesamt } from "./berechnung.js";
import { useT, artName, zahlOrt } from "../sprache.js";
import KohlenstoffZeile from "./KohlenstoffZeile.jsx";
import ArtErgaenzen from "./ArtErgaenzen.jsx";
import { leereFlaeche } from "./speicher.js";
import { useEinstellungen } from "../einstellungen.js";
import { stups, FESTGEHALTEN } from "../stups.js";
import { nk as nkBaustein } from "../werkzeuge/zahlen.js";

const nk = (wert, stellen = 2) => nkBaustein(wert, stellen, zahlOrt());
/* Messwert so, wie er aufgenommen wurde: 23,5 bleibt 23,5 und 25 bleibt 25.
   Vorher stand hier eine ganze Zahl - aus 23,5 cm und 15,5 m wurden in der
   Liste 24 cm und 16 m, obwohl richtig gerechnet wurde. */
const wieGemessen = (wert) => {
  const n = zahl(wert);
  return Number.isFinite(n) && n > 0
    ? n.toLocaleString(zahlOrt(), { maximumFractionDigits: 2 })
    : "–";
};

// Volumen je Baum, auf den Hektar hochgerechnet wie Vorrat und Staemme.
const jeHektarPosten = (baeume, anzahl, staemmeHa) =>
  baeume.map((b) => ({ art: b.art, fm: (volumen(b.bhd, b.hoehe, b.formzahl) * staemmeHa) / anzahl }));

/* Einzelbaeume: jeder Baum wird mit BHD und Hoehe auf einer abgesteckten
   Flaeche erfasst. Aufwendiger als die Winkelzaehlprobe, dafuer hat man die
   Einzelwerte. */
export default function Einzelbaeume({
  arten,
  onArtHinzu,
  flaechen,
  setFlaechen,
  aktiv,
  setAktiv,
  formzahlen,
  formzahlStufen,
  setHinweis,
}) {
  const t = useT();
  /* Mit welcher Flaeche gerade gearbeitet wird. Alles darunter - Groesse,
     Baumliste, Ergebnis - gehoert zu dieser einen; die anderen liegen
     daneben und warten. */
  const dran = flaechen[aktiv] ?? flaechen[0];
  const flaeche = dran.groesse;
  const baeume = dran.baeume;
  const setFlaeche = (wert) =>
    setFlaechen((alle) => alle.map((f) => (f.id === dran.id ? { ...f, groesse: wert } : f)));
  const setBaeume = (wie) =>
    setFlaechen((alle) =>
      alle.map((f) =>
        f.id === dran.id
          ? { ...f, baeume: typeof wie === "function" ? wie(f.baeume) : wie }
          : f,
      ),
    );
  const [art, setArt] = useState(arten[0].name);
  const [bhd, setBhd] = useState("");
  const [groesseOffen, setGroesseOffen] = useState(false);
  const [eigeneOffen, setEigeneOffen] = useState(false);
  // Offen oder nicht; der gemessene Wert landet im Hoehenfeld darunter.
  const [misst, setMisst] = useState(false);
  const [hoehe, setHoehe] = useState("");
  /* Der zuletzt aufgenommene Baum wird kurz hervorgehoben. Im Bestand
     schaut man beim Antippen auf den Baum, nicht auf den Bildschirm -
     der Stups sagt "drin", die Markierung zeigt beim naechsten Blick,
     was drin ist. */
  const [frisch, setFrisch] = useState(null);
  const { stups: stupsAn } = useEinstellungen();

  /* Formzahl des Baums - mit seiner eigenen Hoehe nachgeschlagen, falls fuer
     die Art Hoehenstufen eingetragen sind. Ohne Stufen kommt der Grundwert
     heraus, also genau das Bisherige. */
  const formzahlVon = (name, hoeheM) => formzahlFuer(name, hoeheM, formzahlen, formzahlStufen);
  const gestaffelt = (formzahlStufen?.[art] ?? []).length > 0;

  /* Die Hoehe kommt als Wert herein, nicht aus dem Zustand: Wird der Baum
     direkt aus dem Hoehenmesser heraus aufgenommen, steht die frisch
     gemessene Hoehe noch gar nicht im Feld. */
  const hinzufuegen = (hoeheWert = hoehe) => {
    if (zahl(bhd) <= 0) {
      setHinweis(t("BHD eintragen"));
      return;
    }
    const id = `b${Date.now()}`;
    setBaeume((alle) => [
      ...alle,
      { id, art, bhd, hoehe: hoeheWert, formzahl: String(formzahlVon(art, hoeheWert)) },
    ]);
    if (stupsAn) stups(FESTGEHALTEN);
    setFrisch(id);
    // Baumart stehen lassen - meist misst man mehrere derselben Art nacheinander.
    setBhd("");
    setHoehe("");
  };

  useEffect(() => {
    if (frisch == null) return;
    const uhr = setTimeout(() => setFrisch(null), 1400);
    return () => clearTimeout(uhr);
  }, [frisch]);

  const erg = auswerten(baeume, flaeche);
  /* Alle Flaechen zusammen - die Zahl, die am Ende zaehlt. Gerechnet
     wird mit der Summe der Flaechen, nicht als Mittel der einzelnen
     Hochrechnungen. */
  const ges = flaechenGesamt(flaechen);
  const mehrere = flaechen.length > 1;

  const feldStil = {
    background: "transparent",
    border: "none",
    borderBottom: `1px solid ${farben.line}`,
    color: farben.text,
    padding: "9px 0",
    fontSize: 16,
    width: "100%",
    outline: "none",
  };
  const beschriftung = { fontSize: 10, color: farben.muted, letterSpacing: 0.6 };
  const kennzahl = { fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" };

  return (
    <>
    <div>
      {/* Die Flaechen der Aufnahme in einer Zeile: links die Flaechen (bei
          vielen seitlich wischen), rechts fest die Groesse der aktiven.
          Eine Einzelbaumaufnahme besteht selten aus einer Probeflaeche;
          man steckt zwei oder drei ab und rechnet sie zusammen hoch. Der
          Knopf zeigt mit, wie viele Baeume darauf stehen. */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: groesseOffen ? 8 : 12 }}>
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            gap: 6,
            overflowX: "auto",
            whiteSpace: "nowrap",
            scrollbarWidth: "none",
            overscrollBehaviorX: "contain",
          }}
        >
          {flaechen.map((f, i) => {
            const dabei = i === aktiv;
            return (
              <button
                key={f.id}
                onClick={() => setAktiv(i)}
                aria-pressed={dabei}
                style={{
                  flex: "0 0 auto",
                  background: dabei ? farben.unverb : "transparent",
                  border: `1px solid ${dabei ? farben.unverb : farben.line}`,
                  color: dabei ? farben.bg : farben.muted,
                  borderRadius: 999,
                  padding: "10px 12px",
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                  WebkitTapHighlightColor: "transparent",
                }}
              >
                {t("Fläche {n}", { n: i + 1 })}
                <span style={{ opacity: 0.7, fontWeight: 400 }}>{` · ${f.baeume.length}`}</span>
              </button>
            );
          })}
          <button
            onClick={() => {
              setFlaechen((alle) => [...alle, leereFlaeche(flaeche)]);
              setAktiv(flaechen.length);
            }}
            aria-label={t("+ Fläche")}
            style={{
              flex: "0 0 auto",
              background: "transparent",
              border: `1px dashed ${farben.line}`,
              color: farben.text,
              borderRadius: 999,
              padding: "10px 14px",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            +
          </button>
        </div>
        <button
          onClick={() => setGroesseOffen(!groesseOffen)}
          aria-expanded={groesseOffen}
          aria-label={t("FLÄCHE m²")}
          style={{
            flex: "0 0 auto",
            background: "transparent",
            border: "none",
            color: zahl(flaeche) > 0 ? farben.muted : farben.verb,
            fontSize: 13,
            padding: "10px 0 10px 4px",
            cursor: "pointer",
            whiteSpace: "nowrap",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {zahl(flaeche) > 0 ? `${flaeche} m²` : t("m² fehlt")} ✎
        </button>
      </div>

      {groesseOffen && (
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: 12,
            marginBottom: 14,
            background: farben.surface,
            borderRadius: 12,
            padding: "8px 12px 10px",
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={beschriftung}>{t("FLÄCHE m²")}</div>
            <input
              style={feldStil}
              value={flaeche}
              onChange={(e) => setFlaeche(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && setGroesseOffen(false)}
              inputMode="decimal"
              enterKeyHint="done"
              placeholder={t("Fläche in m²")}
              aria-label={t("Fläche in m²")}
            />
          </div>
          {/* Herausnehmen geht nur, solange kein Baum darauf steht: Eine
              Flaeche mit Baeumen zu loeschen waere ein Tipp, der eine
              halbe Aufnahme kostet, und es gibt kein Zurueck. */}
          {flaechen.length > 1 && baeume.length === 0 && (
            <button
              onClick={() => {
                setFlaechen((alle) => alle.filter((f) => f.id !== dran.id));
                setAktiv(Math.max(0, aktiv - 1));
                setGroesseOffen(false);
              }}
              aria-label={t("Diese Fläche entfernen")}
              style={{
                background: "transparent",
                border: "none",
                color: farben.muted,
                fontSize: 12,
                padding: "10px 0",
                cursor: "pointer",
              }}
            >
              {t("Fläche entfernen")}
            </button>
          )}
          <button
            onClick={() => setGroesseOffen(false)}
            style={{
              background: farben.surfaceHi,
              border: `1px solid ${farben.line}`,
              color: farben.text,
              borderRadius: 10,
              padding: "10px 14px",
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {t("Fertig")}
          </button>
        </div>
      )}

      <div style={{ background: farben.surface, borderRadius: 14, padding: "12px 14px", marginBottom: 14 }}>
        {/* Baumarten in EINER Zeile zum Wischen statt in bis zu sieben
            Reihen. Am Ende „+ eigene“ fuer eine Art, die nicht dabei ist. */}
        <div
          style={{
            display: "flex",
            gap: 6,
            overflowX: "auto",
            whiteSpace: "nowrap",
            scrollbarWidth: "none",
            overscrollBehaviorX: "contain",
            marginBottom: eigeneOffen ? 8 : 12,
          }}
        >
          {arten.map((a) => (
            <button
              key={a.name}
              onClick={() => setArt(a.name)}
              aria-pressed={art === a.name}
              style={{
                flex: "0 0 auto",
                background: art === a.name ? farben.unverb : "transparent",
                border: `1px solid ${art === a.name ? farben.unverb : farben.line}`,
                color: art === a.name ? farben.bg : farben.muted,
                borderRadius: 999,
                padding: "10px 13px",
                fontSize: 14,
                // Gleiche Staerke an und aus, sonst wird der Knopf beim Antippen breiter.
                fontWeight: 600,
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
              }}
            >
              {artName(a.name)}
            </button>
          ))}
          <button
            onClick={() => setEigeneOffen(!eigeneOffen)}
            aria-expanded={eigeneOffen}
            style={{
              flex: "0 0 auto",
              background: "transparent",
              border: `1px dashed ${farben.line}`,
              color: farben.muted,
              borderRadius: 999,
              padding: "10px 13px",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            {t("+ eigene")}
          </button>
        </div>

        {eigeneOffen && (
          <div style={{ marginBottom: 14 }}>
            <ArtErgaenzen
              onHinzu={(name) => {
                const grund = onArtHinzu(name);
                // Gleich ausgewaehlt: Wer sie eintraegt, will sie als Naechstes messen.
                if (!grund) {
                  setArt(name);
                  setEigeneOffen(false);
                }
                return grund;
              }}
              setHinweis={setHinweis}
            />
          </div>
        )}

        {/* BHD und Hoehe nebeneinander, darunter die beiden Knoepfe in
            voller Breite.

            Vorher standen BHD, Hoehe, ein 📐-Knopf und ein "+" in EINER
            Zeile. Auf 320 px blieb vom Hoehenfeld ein Streifen uebrig
            ("Höhe in r"), und der Weg zur Hoehenmessung war das
            kleinste Ziel auf dem Bildschirm - obwohl er zum
            meistgebrauchten gehoert. */}
        <div style={{ display: "flex", gap: 14 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={beschriftung}>{t("BHD cm")}</div>
            <input
              style={{ ...feldStil, fontSize: 26, fontWeight: 700 }}
              value={bhd}
              onChange={(e) => setBhd(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && hinzufuegen()}
              inputMode="decimal"
              placeholder={t("BHD in cm")}
              aria-label={t("BHD cm")}
            />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Die geltende Formzahl klein rechts neben der Beschriftung statt
                als eigene Zeile. Mit Hoehenstufen haengt sie von der Hoehe ab
                (dann mit *), deshalb steht sie hier beim Hoehenfeld. */}
            <div style={{ ...beschriftung, display: "flex", justifyContent: "space-between", gap: 6 }}>
              <span>{t("HÖHE m")}</span>
              <span style={{ letterSpacing: 0, fontVariantNumeric: "tabular-nums" }}>
                {t("Formzahl")} {nk(formzahlVon(art, hoehe), 2)}
                {gestaffelt ? "*" : ""}
              </span>
            </div>
            <input
              style={{ ...feldStil, fontSize: 26, fontWeight: 700 }}
              value={hoehe}
              onChange={(e) => setHoehe(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && hinzufuegen()}
              inputMode="decimal"
              placeholder={t("Höhe in m")}
              aria-label={t("HÖHE m")}
            />
          </div>
        </div>

        <button
          onClick={() => setMisst(true)}
          aria-label={t("HÖHE messen")}
          style={{
            width: "100%",
            background: "transparent",
            border: `1px solid ${farben.line}`,
            color: farben.text,
            borderRadius: 12,
            padding: "13px 0",
            fontSize: 15,
            marginTop: 12,
            cursor: "pointer",
          }}
        >
          {t("📐 Höhe messen")}
        </button>

        {/* Der Knopf, der am haeufigsten getroffen werden muss, ist der
            groesste - und er sagt, was er tut. Ein blosses "+" am Rand
            war beides nicht. */}
        <button
          onClick={() => hinzufuegen()}
          style={{
            width: "100%",
            background: farben.unverb,
            border: "none",
            color: farben.bg,
            borderRadius: 14,
            padding: "16px 0",
            fontSize: 17,
            fontWeight: 700,
            marginTop: 10,
            cursor: "pointer",
          }}
        >
          {t("+ Baum aufnehmen")}
        </button>

      </div>

      {erg.anzahl > 0 && (
        <div style={{ background: farben.surface, borderRadius: 14, padding: "12px 14px", marginBottom: 14 }}>
          <div style={{ ...beschriftung, marginBottom: 8 }}>
            {/* Bei mehreren Flaechen muss dabeistehen, von welcher die
                Zahlen sind - sonst liest man das Ergebnis der einen als
                das der ganzen Aufnahme. */}
            {mehrere ? `${t("Fläche {n}", { n: aktiv + 1 })} · ` : ""}
            {erg.anzahl === 1
              ? t("ERGEBNIS · {n} Baum", { n: erg.anzahl })
              : t("ERGEBNIS · {n} Bäume", { n: erg.anzahl })}
          </div>

          {erg.jeHektar ? (
            <div style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", gap: 14 }}>
              <div style={{ flex: 1 }}>
                <div style={kennzahl}>{nk(erg.jeHektar.vorrat, 1)}</div>
                <div style={{ fontSize: 10, color: farben.muted }}>{t("Vorrat fm/ha")}</div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={kennzahl}>{nk(erg.jeHektar.grundflaeche, 1)}</div>
                <div style={{ fontSize: 10, color: farben.muted }}>{t("Grundfläche m²/ha")}</div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={kennzahl}>{nk(erg.jeHektar.staemme, 0)}</div>
                <div style={{ fontSize: 10, color: farben.muted }}>{t("Stämme/ha")}</div>
              </div>
            </div>
              <KohlenstoffZeile posten={jeHektarPosten(baeume, erg.anzahl, erg.jeHektar.staemme)} />
            </div>
          ) : (
            <div style={{ fontSize: 12, color: farben.verb, marginBottom: 10 }}>
              {t("Fläche eintragen, dann wird auf Hektar hochgerechnet.")}
            </div>
          )}

          <div style={{ fontSize: 12, color: farben.muted, lineHeight: 1.6 }}>
            {t("Summe Grundfläche {g} m² · Summe Volumen {v} fm", {
              g: nk(erg.summeG, 3),
              v: nk(erg.summeV, 3),
            })}
            <br />
            {t("Mittelhöhe {h} m · Grundflächenmittelstamm {d} cm", {
              h: nk(erg.mittelHoehe, 1),
              d: nk(erg.dg, 1),
            })}
          </div>
        </div>
      )}

      {/* Alle Flaechen zusammen. Das ist die Zahl, die am Ende in den
          Bogen kommt - die einzelne Flaeche ist nur eine Stichprobe
          davon. Steht deshalb hervorgehoben darunter. */}
      {mehrere && ges.anzahl > 0 && (
        <div
          style={{
            border: `1px solid ${farben.unverb}`,
            borderRadius: 14,
            padding: "12px 14px",
            marginBottom: 14,
          }}
        >
          <div style={{ ...beschriftung, marginBottom: 8, color: farben.unverb }}>
            {ges.anzahl === 1
              ? t("ALLE FLÄCHEN · {n} Baum auf {m} m²", {
                  n: ges.anzahl,
                  m: nk(ges.flaecheGesamt, 0),
                })
              : t("ALLE FLÄCHEN · {n} Bäume auf {m} m²", {
                  n: ges.anzahl,
                  m: nk(ges.flaecheGesamt, 0),
                })}
          </div>

          {ges.jeHektar ? (
            <div>
            <div style={{ display: "flex", gap: 14 }}>
              <div style={{ flex: 1 }}>
                <div style={kennzahl}>{nk(ges.jeHektar.vorrat, 1)}</div>
                <div style={{ fontSize: 10, color: farben.muted }}>{t("Vorrat fm/ha")}</div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={kennzahl}>{nk(ges.jeHektar.grundflaeche, 1)}</div>
                <div style={{ fontSize: 10, color: farben.muted }}>{t("Grundfläche m²/ha")}</div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={kennzahl}>{nk(ges.jeHektar.staemme, 0)}</div>
                <div style={{ fontSize: 10, color: farben.muted }}>{t("Stämme/ha")}</div>
              </div>
            </div>
              <KohlenstoffZeile
                posten={jeHektarPosten(
                  flaechen.filter((f) => zahl(f.groesse) > 0).flatMap((f) => f.baeume),
                  ges.anzahl,
                  ges.jeHektar.staemme,
                )}
              />
            </div>
          ) : (
            <div style={{ fontSize: 12, color: farben.verb }}>
              {t("Fläche eintragen, dann wird auf Hektar hochgerechnet.")}
            </div>
          )}

          {/* Wird gerechnet, ohne es zu sagen, stimmt die Zahl nicht und
              niemand sieht warum. */}
          {ges.ohneGroesse > 0 && (
            <div style={{ fontSize: 11, color: farben.verb, marginTop: 8, lineHeight: 1.5 }}>
              {ges.ohneGroesse === 1
                ? t("Eine Fläche hat keine Größe – ihre Bäume sind hier nicht mitgerechnet.")
                : t("{n} Flächen haben keine Größe – ihre Bäume sind hier nicht mitgerechnet.", {
                    n: ges.ohneGroesse,
                  })}
            </div>
          )}
        </div>
      )}

      {baeume.length > 0 && (
        <div style={{ border: `1px solid ${farben.line}`, borderRadius: 10, overflow: "hidden" }}>
          {baeume.map((b, i) => (
            <div
              key={b.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "12px 10px",
                borderTop: i === 0 ? "none" : `1px solid ${farben.line}`,
                fontSize: 14,
                /* Der zuletzt aufgenommene Baum bleibt kurz markiert. */
                background: b.id === frisch ? farben.surfaceHi : "transparent",
                transition: "background 400ms",
              }}
            >
              <div style={{ width: 22, color: farben.muted, fontVariantNumeric: "tabular-nums" }}>{i + 1}</div>
              <div style={{ flex: 1, fontWeight: 600, minWidth: 0 }}>{artName(b.art)}</div>
              <div style={{ fontVariantNumeric: "tabular-nums", color: farben.muted }}>
                {wieGemessen(b.bhd)} cm · {wieGemessen(b.hoehe)} m
              </div>
              <div style={{ fontVariantNumeric: "tabular-nums", width: 62, textAlign: "right" }}>
                {nk(volumen(b.bhd, b.hoehe, b.formzahl), 3)}
              </div>
              <button
                onClick={() => setBaeume((alle) => alle.filter((x) => x.id !== b.id))}
                aria-label={t("Baum entfernen")}
                style={{
                  background: "none",
                  border: "none",
                  color: farben.muted,
                  fontSize: 18,
                  cursor: "pointer",
                  padding: "0 2px",
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>

      {/* Steht der BHD schon da, ist der Baum mit dem Übernehmen fertig -
          das zweite Antippen von "+ Baum aufnehmen" sagte nichts mehr
          dazu. Fehlt der BHD, landet die Höhe wie bisher nur im Feld:
          Ohne ihn gibt es keinen Baum, den man aufnehmen koennte. */}
      <Hoehenmesser
        offen={misst}
        onSchliessen={() => setMisst(false)}
        uebernehmenText={zahl(bhd) > 0 ? t("Übernehmen & aufnehmen") : undefined}
        onUebernehmen={(wert) => {
          // Mit Komma, wie alles andere im deutschen Bildschirm auch.
          const text = nk(wert, 2);
          setHoehe(text);
          setMisst(false);
          if (zahl(bhd) > 0) hinzufuegen(text);
        }}
      />
    </>
  );
}
