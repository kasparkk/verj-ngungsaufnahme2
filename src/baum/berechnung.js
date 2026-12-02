/* Rechnungen der Baummessung.

   Grundflaeche  g = pi * (d/2)^2   (d = BHD, auf Meter gebracht)
   Schaftvolumen V = g * h * f      (f = Formzahl)

   Die Formzahl beschreibt, wie stark sich der Stamm nach oben verjuengt -
   ein Baum ist eben kein Zylinder. Die Werte unten sind gaengige Richtwerte
   fuer Derbholz und in der App aenderbar: je nach Herkunft, Alter und
   Bonitaet weichen sie ab, und wer eigene Zahlen aus der Massentafel hat,
   soll sie eintragen koennen. Das Ergebnis ist eine Schaetzung, keine
   Massentafel-Genauigkeit. */
import { leseZahl as zahl } from "../werkzeuge/zahlen.js";

export const BAUMARTEN = [
  { name: "Fichte", formzahl: 0.5 },
  { name: "Kiefer", formzahl: 0.47 },
  { name: "Tanne", formzahl: 0.51 },
  { name: "Douglasie", formzahl: 0.48 },
  { name: "Lärche", formzahl: 0.46 },
  { name: "Buche", formzahl: 0.5 },
  { name: "Eiche", formzahl: 0.51 },
  { name: "Birke", formzahl: 0.45 },
  { name: "Erle", formzahl: 0.47 },
  { name: "Esche", formzahl: 0.48 },
  { name: "Ahorn", formzahl: 0.48 },
  { name: "Linde", formzahl: 0.47 },
  { name: "Pappel", formzahl: 0.44 },
];

export const STANDARD_FORMZAHL = 0.5;

/* Die Liste oben deckt ab, was in Brandenburg im Bestand steht - aber eben
   nicht alles. Eigene Arten kommen hinten dran und bekommen die
   Standard-Formzahl, bis jemand eine eintraegt: Eine erfundene Zahl fuer
   eine Art, die ich nicht kenne, waere schlechter als die offen
   erkennbare 0,5.

   Gleiche Namen fallen weg (ohne Ruecksicht auf Gross- und
   Kleinschreibung), damit "Robinie" nicht zweimal in der Liste steht und
   zwei getrennte Zaehlungen fuehrt. */
export function alleArten(eigene) {
  const bekannt = new Set(BAUMARTEN.map((a) => a.name.toLowerCase()));
  const dazu = [];
  for (const roh of eigene ?? []) {
    const name = String(roh ?? "").trim();
    if (!name || bekannt.has(name.toLowerCase())) continue;
    bekannt.add(name.toLowerCase());
    dazu.push({ name, formzahl: STANDARD_FORMZAHL, eigen: true });
  }
  return [...BAUMARTEN, ...dazu];
}

// Nimmt Komma wie Punkt als Dezimaltrenner - im Feld tippt niemand Punkte.
// Eingabe lesen ("12,5" -> 12.5, Unlesbares -> 0); kommt aus den Bausteinen.
export { zahl };

// BHD in Zentimetern -> Grundflaeche in Quadratmetern.
export function grundflaeche(bhdCm) {
  const d = zahl(bhdCm) / 100;
  return Math.PI * (d / 2) ** 2;
}

// Schaftvolumen in Kubikmetern (Festmeter).
export function volumen(bhdCm, hoeheM, formzahl) {
  return grundflaeche(bhdCm) * zahl(hoeheM) * (zahl(formzahl) || STANDARD_FORMZAHL);
}

/* Auswertung ueber alle eingetragenen Baeume.
   flaecheM2 = aufgenommene Flaeche; nur damit ist die Hochrechnung je Hektar
   moeglich. */
/* Mehrere Probeflaechen zusammen hochrechnen.

   Richtig ist: alle Baeume durch die SUMME der Flaechen - nicht der
   Mittelwert der einzelnen Hochrechnungen. Sonst zaehlt eine kleine
   Flaeche mit drei Baeumen genauso schwer wie eine grosse mit dreissig.

   Flaechen ohne eingetragene Groesse bleiben draussen: Ihre Baeume
   wuerden die Dichte erhoehen, ohne Flaeche dazuzugeben. Wie viele es
   sind, steht im Ergebnis - verschwiegen wird nichts. */
export function flaechenGesamt(flaechen) {
  const liste = Array.isArray(flaechen) ? flaechen : [];
  const mitGroesse = liste.filter((f) => zahl(f.groesse) > 0);
  const summeFlaeche = mitGroesse.reduce((s, f) => s + zahl(f.groesse), 0);
  const baeume = mitGroesse.flatMap((f) => f.baeume ?? []);
  return {
    ...auswerten(baeume, summeFlaeche),
    flaecheGesamt: summeFlaeche,
    anzahlFlaechen: mitGroesse.length,
    ohneGroesse: liste.filter((f) => zahl(f.groesse) <= 0 && (f.baeume ?? []).length > 0).length,
  };
}

export function auswerten(baeume, flaecheM2) {
  const gueltig = baeume.filter((b) => zahl(b.bhd) > 0);
  const anzahl = gueltig.length;

  const summeG = gueltig.reduce((s, b) => s + grundflaeche(b.bhd), 0);
  const summeV = gueltig.reduce((s, b) => s + volumen(b.bhd, b.hoehe, b.formzahl), 0);

  const mittelHoehe = anzahl
    ? gueltig.reduce((s, b) => s + zahl(b.hoehe), 0) / anzahl
    : 0;

  /* Durchmesser des Grundflaechenmittelstamms: der Baum, der die
     durchschnittliche Grundflaeche hat. Forstlich ueblicher als das blosse
     Mittel der Durchmesser, weil die Grundflaeche quadratisch waechst. */
  const dg = anzahl ? Math.sqrt((4 * (summeG / anzahl)) / Math.PI) * 100 : 0;

  const flaeche = zahl(flaecheM2);
  const jeHektar = flaeche > 0 ? 10000 / flaeche : null;

  return {
    anzahl,
    summeG,
    summeV,
    mittelHoehe,
    dg,
    jeHektar: jeHektar && {
      staemme: anzahl * jeHektar,
      grundflaeche: summeG * jeHektar,
      vorrat: summeV * jeHektar,
    },
  };
}

/* --- Winkelzaehlprobe (Bitterlich) -------------------------------------

   Man dreht sich am Standpunkt einmal im Kreis und zaehlt jeden Baum, der in
   Brusthoehe breiter erscheint als der Spalt am Zaehlstab. Die Flaeche muss
   dabei nicht abgesteckt werden - das ist der Witz des Verfahrens:

       Grundflaeche je Hektar = gezaehlte Baeume * Zaehlfaktor

   Mit der mittleren Hoehe und der Formzahl daraus der Vorrat:

       Vorrat je Hektar = G/ha * Hoehe * Formzahl                           */

export const ZAEHLFAKTOREN = [1, 2, 4];

// Mittelwert der eingetragenen Hoehen; leere Felder zaehlen nicht mit.
export function mittel(werte) {
  const zahlen = (werte ?? []).map(zahl).filter((n) => n > 0);
  if (!zahlen.length) return 0;
  return zahlen.reduce((s, n) => s + n, 0) / zahlen.length;
}

export function wzpAuswerten(arten, zaehlfaktor, formzahlen, bestandesalter, formzahlStufen) {
  const k = zahl(zaehlfaktor) || 4;

  const jeArt = arten.map((a) => {
    const anzahl = Math.max(0, Math.round(zahl(a.anzahl)));
    const mittelHoehe = mittel(a.hoehen);
    /* Formzahl aus den Hoehenstufen, wenn welche eingetragen sind - sonst
       der Grundwert der Art. Nachgeschlagen wird mit der Mittelhoehe, denn
       mit ihr wird hier auch gerechnet. */
    const formzahl = formzahlFuer(a.name, mittelHoehe, formzahlen, formzahlStufen);
    const gHa = anzahl * k;

    /* Mittelstamm aus den gemessenen Durchmessern: nicht das schlichte Mittel,
       sondern der Grundflaechenmittelstamm - der Baum mit der mittleren
       Grundflaeche. Weil die Grundflaeche quadratisch mit dem Durchmesser
       waechst, liegt er ueber dem arithmetischen Mittel (30 und 40 cm ergeben
       35,4 statt 35,0 cm). Mit ihm laesst sich die Grundflaeche je Hektar in
       eine Stammzahl umrechnen. */
    /* Alter: je Baumart eintragbar, sonst gilt das Bestandesalter. Im
       Mischbestand sind die Arten oft verschieden alt, und die Ertragstafel
       wird ohnehin je Baumart gewaehlt. */
    const alterJahre = zahl(a.alter) || zahl(bestandesalter);

    const dm = (a.durchmesser ?? []).map(zahl).filter((d) => d > 0);
    const dg = dm.length ? Math.sqrt(dm.reduce((s, d) => s + d * d, 0) / dm.length) : 0;
    const gMittelstamm = dg > 0 ? grundflaeche(dg) : 0;
    const nHa = gMittelstamm > 0 ? gHa / gMittelstamm : 0;
    const vMittelstamm = gMittelstamm * mittelHoehe * formzahl;

    return {
      ...a,
      anzahl,
      alterJahre,
      mittelHoehe,
      formzahl,
      gHa,
      vHa: gHa * mittelHoehe * formzahl,
      dg,
      gMittelstamm,
      nHa,
      vMittelstamm,
    };
  });

  return {
    jeArt,
    gesamt: {
      anzahl: jeArt.reduce((s, a) => s + a.anzahl, 0),
      gHa: jeArt.reduce((s, a) => s + a.gHa, 0),
      vHa: jeArt.reduce((s, a) => s + a.vHa, 0),
      nHa: jeArt.reduce((s, a) => s + a.nHa, 0),
    },
  };
}

/* Grenzradius bei der Winkelzaehlprobe.

   Am Standpunkt zaehlt ein Baum, wenn er in Brusthoehe breiter erscheint
   als der Spalt am Zaehlstab. Bei Baeumen, die genau an der Grenze
   stehen, hilft das Auge nicht weiter - dann wird gemessen.

   Ein Baum vertritt die Grundflaeche g = pi*d²/4 auf der Kreisflaeche
   pi*r². Je Hektar sind das k = 2500 * d² / r². Aufgeloest:

       r = 50 * d / sqrt(k)        (d und r in Metern)
       r = 0,5 * BHD / sqrt(k)     (BHD in cm, r in m)

   Gegenprobe gegen die gebraeuchlichen Zaehlstaebe: k=1 ergibt ein
   Spaltverhaeltnis von 1:50, k=4 eines von 1:25 - genau die ueblichen
   Werte. Die Formel ist damit nicht nur hergeleitet, sondern auch an
   bekannten Geraeten geprueft.

   Steht der Baum NAEHER als der Grenzradius, zaehlt er. */
export function grenzRadius(bhdCm, zaehlfaktor) {
  const d = zahl(bhdCm);
  const k = zahl(zaehlfaktor);
  if (!(d > 0) || !(k > 0)) return null;
  return (0.5 * d) / Math.sqrt(k);
}

/* Zaehlt der Baum? Rueckgabe null heisst: nicht entscheidbar.

   Genau auf der Grenze zaehlt er mit - so ist die Regel, und ein
   Unentschieden hilft im Gelaende niemandem. */
export function zaehltMit(bhdCm, zaehlfaktor, entfernungM) {
  const r = grenzRadius(bhdCm, zaehlfaktor);
  const e = zahl(entfernungM);
  if (r == null || !(e > 0)) return null;
  return e <= r;
}

/* Formzahl nachschlagen - je Baumart, wahlweise nach Hoehe gestaffelt.

   Die Formzahl beschreibt, wie stark sich der Stamm nach oben verjuengt.
   Sie ist nicht konstant: Ein junger, schlanker Baum hat eine andere als
   ein alter, abholziger derselben Art. Richtige Schaftformfunktionen
   bilden das ueber Hoehe UND Durchmesser ab; eine Staffelung nach Hoehe
   kommt dem naeher als eine einzige Zahl je Art.

   AUSDRUECKLICH OHNE MITGELIEFERTE WERTE. Die Stufen sind leer, bis
   jemand welche eintraegt - aus der Ertragstafel oder der Anweisung, mit
   der im Betrieb gearbeitet wird. Erfundene Zahlen, die nach Forstwerten
   aussehen, waeren hier das Schlimmste: Sie verzerrten jeden Vorrat
   still und waeren von richtigen nicht zu unterscheiden.

   Aufbau einer Stufenliste je Baumart:
     [{ bis: 15, wert: 0.55 }, { bis: 25, wert: 0.50 }]
   Gelesen als: bis einschliesslich 15 m gilt 0,55, darueber bis 25 m
   gilt 0,50, daruber der Grundwert der Art.

   Ohne Stufen oder ohne brauchbare Hoehe gilt der Grundwert - die
   Rechnung bleibt also genau die bisherige, solange niemand etwas
   eintraegt. */
export function formzahlFuer(baumart, hoeheM, formzahlen, stufenJeArt) {
  const grund = zahl(formzahlen?.[baumart]) || STANDARD_FORMZAHL;
  const h = zahl(hoeheM);
  const stufen = stufenJeArt?.[baumart];
  if (!Array.isArray(stufen) || !stufen.length || !(h > 0)) return grund;

  const brauchbar = stufen
    .map((s) => ({ bis: zahl(s?.bis), wert: zahl(s?.wert) }))
    .filter((s) => s.bis > 0 && s.wert > 0)
    .sort((a, b) => a.bis - b.bis);

  const treffer = brauchbar.find((s) => h <= s.bis);
  return treffer ? treffer.wert : grund;
}
