/* Prueft die Rechnungen der Baummessung - ohne Browser, in einer Sekunde.

   Hier stehen die Formeln, bei denen ein Fehler still durchgeht: eine
   falsche Hoehe oder ein falscher Grenzradius sehen auf dem Bildschirm
   genauso aus wie ein richtiger. Die Oberflaeche kann man ansehen, eine
   Formel nicht.

   Aufruf:  node pruefungen/rechnung.mjs
*/
import {
  baumHoehe, neigungAusBeta, geglaettet, unruhe, waagerechteEntfernung,
  entfernungAusNeigung, NEIGUNG_GRENZE_M,
} from "../src/baum/hoehe.js";
import { grenzRadius, zaehltMit, grundflaeche, volumen, formzahlFuer, wzpAuswerten } from "../src/baum/berechnung.js";
import { kohlenstoff } from "../src/baum/kohlenstoff.js";
import { mittle } from "../src/monitoring/mitteln.js";
import { lesePhgf, leseGga, leseEinzelzahl, neuerLeser } from "../src/geraet.js";
import { stups, stupsMoeglich, FESTGEHALTEN, FERTIG, GEZAEHLT } from "../src/stups.js";

let ok = 0;
let schlecht = 0;
const pruefe = (name, ist, soll) => {
  const gut = String(ist) === String(soll);
  gut ? ok++ : schlecht++;
  console.log(`   ${gut ? "✓" : "✗ FEHLER"}  ${name}: ${ist}${gut ? "" : `  (erwartet ${soll})`}`);
};
const r = (x, n = 3) => (x == null ? null : Math.round(x * 10 ** n) / 10 ** n);
const titel = (t) => console.log(`\n${t}`);

titel("BAUMHÖHE aus zwei Winkeln");
pruefe("20 m, +45°/−10° von Hand nachgerechnet", r(baumHoehe(20, -10, 45)), 23.527);
pruefe("Fuß waagerecht → d·tan(oben)", r(baumHoehe(15, 0, 30)), r(15 * Math.tan(Math.PI / 6)));
pruefe("25 m, ±45° → 2 × 25 m", r(baumHoehe(25, -45, 45)), 50);
pruefe("linear in der Entfernung", r(baumHoehe(22, -10, 45) / baumHoehe(20, -10, 45), 4), 1.1);
pruefe("Entfernung 0", baumHoehe(0, -10, 45), null);
pruefe("Spitze unter dem Fuß", baumHoehe(20, 45, -10), null);
pruefe("senkrecht nach oben", baumHoehe(20, -10, 90), null);
pruefe("Text statt Winkel", baumHoehe(20, "abc", 45), null);
/* Ein fehlender Winkel ist keine Null. Number(null) ist 0 - damit kam aus
   "Entfernung eingetragen, erst einen Winkel festgehalten" eine Hoehe
   heraus, die den anderen Winkel als waagerecht annahm. Gefunden beim
   Ausblenden des Suchers: Nach dem Freigeben der Spitze stand plotzlich
   3,5 m da statt "–". */
pruefe("Spitze fehlt noch", baumHoehe(20, -10, null), null);
pruefe("Fuß fehlt noch", baumHoehe(20, null, 45), null);
pruefe("leeres Feld ist kein Winkel", baumHoehe(20, "", 45), null);
pruefe("undefined ist kein Winkel", baumHoehe(20, -10, undefined), null);

titel("NEIGUNG aus der Gerätelage (beta − 90 = Kameraachse)");
pruefe("senkrecht gehalten = waagerecht", neigungAusBeta(90), 0);
pruefe("nach oben gekippt", neigungAusBeta(135), 45);
pruefe("flach hingelegt", neigungAusBeta(0), -90);
pruefe("kein Wert", neigungAusBeta(undefined), null);

titel("GLÄTTEN – Median, nicht Mittelwert");
const J = 10000;
const w = (...v) => v.map((x, i) => ({ zeit: J - i * 50, wert: x }));
pruefe("ruhige Werte", geglaettet(w(30, 30.2, 29.8, 30.1, 29.9), J), 30);
pruefe("ein Ausreißer zieht nicht mit", geglaettet(w(30, 30.1, 29.9, 30.2, 70), J), 30.1);
pruefe("  (Mittelwert wäre)", r((30 + 30.1 + 29.9 + 30.2 + 70) / 5, 1), 38);
pruefe("alte Werte fallen aus dem Fenster",
  geglaettet([{ zeit: J - 5000, wert: 80 }, { zeit: J - 100, wert: 12 }, { zeit: J - 200, wert: 12 }], J), 12);
pruefe("nichts Frisches", geglaettet([{ zeit: J - 9000, wert: 5 }], J), null);
pruefe("Unruhe ist die Spanne", unruhe(w(20, 35), J), 15);

titel("WAAGERECHTE ENTFERNUNG (AR) – Höhe geht NICHT ein");
pruefe("3-4-5 in der Ebene", r(waagerechteEntfernung({ x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: 4 })), 5);
pruefe("4 m Höhenunterschied ändern nichts",
  r(waagerechteEntfernung({ x: 0, y: 0, z: 0 }, { x: 3, y: -4, z: 4 })), 5);
pruefe("  (Schrägstrecke wäre)", r(Math.sqrt(9 + 16 + 16)), 6.403);
pruefe("ohne Punkt", waagerechteEntfernung(null, { x: 1, y: 0, z: 1 }), null);

titel("GRENZSTAMM – gegen die bekannten Zählstäbe");
pruefe("k=4, BHD 30 cm → 7,50 m", r(grenzRadius(30, 4), 2), 7.5);
pruefe("k=1 ergibt Spaltverhältnis 1:50", r(grenzRadius(30, 1) / 0.3, 2), 50);
pruefe("k=4 ergibt Spaltverhältnis 1:25", r(grenzRadius(30, 4) / 0.3, 2), 25);
for (const k of [1, 2, 4]) {
  const rad = grenzRadius(30, k);
  pruefe(`Rückrechnung k=${k}`, r((2500 * 0.09) / (rad * rad), 4), k);
}
pruefe("doppelter BHD = doppelter Radius", r(grenzRadius(60, 4) / grenzRadius(30, 4), 2), 2);
pruefe("näher als die Grenze zählt", zaehltMit(30, 4, 7.0), true);
pruefe("weiter weg zählt nicht", zaehltMit(30, 4, 8.0), false);
pruefe("genau auf der Grenze zählt mit", zaehltMit(30, 4, 7.5), true);
pruefe("ohne Entfernung keine Aussage", zaehltMit(30, 4, null), null);

titel("ENTFERNUNG AUS DER NEIGUNG");
/* Gegenprobe: aus der Entfernung den Winkel rechnen, daraus wieder die
   Entfernung - es muss dasselbe herauskommen. */
const winkelFuer = (h, d) => -(Math.atan(h / d) * 180) / Math.PI;
for (const d of [3, 5, 7.5, 25]) {
  pruefe(`${d} m hin und zurück`, r(entfernungAusNeigung(1.6, winkelFuer(1.6, d)).d, 3), d);
}
pruefe("45° → genau die Handyhöhe", r(entfernungAusNeigung(1.6, -45).d, 4), 1.6);
pruefe("doppelte Handyhöhe = doppelte Entfernung",
  r(entfernungAusNeigung(3, -20).d / entfernungAusNeigung(1.5, -20).d, 4), 2);

/* Der Punkt, um den es geht: Nah dran eng, weit weg wertlos. Geht diese
   Prüfung kaputt, verspricht die App eine Genauigkeit, die es nicht gibt. */
const spanne = (d) => {
  const e = entfernungAusNeigung(1.6, winkelFuer(1.6, d));
  return Math.round(((e.max - e.min) / e.d) * 100);
};
pruefe("auf 5 m ist die Spanne 12 % breit", spanne(5), 12);
pruefe("auf 25 m sind es 59 %", spanne(25), 59);
pruefe("5 m gilt als brauchbar", entfernungAusNeigung(1.6, winkelFuer(1.6, 5)).brauchbar, true);
pruefe("25 m nicht mehr", entfernungAusNeigung(1.6, winkelFuer(1.6, 25)).brauchbar, false);
pruefe(`die Grenze liegt bei ${NEIGUNG_GRENZE_M} m`,
  entfernungAusNeigung(1.6, winkelFuer(1.6, NEIGUNG_GRENZE_M)).brauchbar, true);
pruefe("knapp darüber nicht",
  entfernungAusNeigung(1.6, winkelFuer(1.6, NEIGUNG_GRENZE_M + 0.2)).brauchbar, false);

pruefe("waagerecht gibt es nichts", entfernungAusNeigung(1.6, 0), null);
pruefe("nach oben gepeilt auch nicht", entfernungAusNeigung(1.6, 12), null);
pruefe("ohne Handyhöhe nichts", entfernungAusNeigung(0, -20), null);
pruefe("unsinnige Handyhöhe (4 m) nichts", entfernungAusNeigung(4, -20), null);
pruefe("sehr flach: nach oben offen", entfernungAusNeigung(1.6, -0.9).max, null);

titel("GRUNDFLÄCHE UND VOLUMEN");
pruefe("BHD 30 cm → π/4·0,3²", r(grundflaeche(30), 5), r(Math.PI / 4 * 0.09, 5));
pruefe("Volumen = g · h · f", r(volumen(30, 25, 0.5), 4), r(Math.PI / 4 * 0.09 * 25 * 0.5, 4));

titel("FORMZAHL nachschlagen");
const fz = { Fichte: "0.5", Buche: "0.52" };
const st = { Fichte: [{ bis: 15, wert: 0.55 }, { bis: 25, wert: 0.5 }] };
pruefe("ohne Stufen gilt der Grundwert", formzahlFuer("Fichte", 18, fz, {}), 0.5);
pruefe("ohne Höhe gilt der Grundwert", formzahlFuer("Fichte", null, fz, st), 0.5);
pruefe("12 m fällt in die erste Stufe", formzahlFuer("Fichte", 12, fz, st), 0.55);
pruefe("genau 15 m noch erste Stufe", formzahlFuer("Fichte", 15, fz, st), 0.55);
pruefe("15,1 m schon zweite", formzahlFuer("Fichte", 15.1, fz, st), 0.5);
pruefe("über allen Stufen: Grundwert", formzahlFuer("Fichte", 40, fz, st), 0.5);
pruefe("andere Art hat keine Stufen", formzahlFuer("Buche", 12, fz, st), 0.52);
pruefe("unbekannte Art → Standard", formzahlFuer("Robinie", 12, fz, st), 0.5);
pruefe("unsortierte Stufen werden sortiert",
  formzahlFuer("X", 12, {}, { X: [{ bis: 25, wert: 0.4 }, { bis: 15, wert: 0.6 }] }), 0.6);
pruefe("leere Zeilen werden übergangen",
  formzahlFuer("X", 12, { X: "0.5" }, { X: [{ bis: "", wert: "" }, { bis: 15, wert: 0.6 }] }), 0.6);
pruefe("nur Müll → Grundwert",
  formzahlFuer("X", 12, { X: "0.5" }, { X: [{ bis: "abc", wert: "x" }] }), 0.5);

pruefe("Komma im Feld wird gelesen",
  formzahlFuer("X", 12, {}, { X: [{ bis: "15", wert: "0,55" }] }), 0.55);

titel("WINKELZÄHLPROBE mit Höhenstufen");
const arten = [{ name: "Fichte", anzahl: 10, hoehen: [12, 12], durchmesser: [30] }];
const ohne = wzpAuswerten(arten, 4, { Fichte: "0.5" }, 60, {});
const mit = wzpAuswerten(arten, 4, { Fichte: "0.5" }, 60, { Fichte: [{ bis: 15, wert: 0.55 }] });
pruefe("ohne Stufen: 40 · 12 · 0,50", r(ohne.jeArt[0].vHa, 2), 240);
pruefe("mit Stufe:   40 · 12 · 0,55", r(mit.jeArt[0].vHa, 2), 264);
pruefe("Formzahl steht im Ergebnis (Export!)", mit.jeArt[0].formzahl, 0.55);
pruefe("Grundfläche bleibt unberührt", r(mit.jeArt[0].gHa, 2), 40);
/* Mittelhoehe 20 m liegt ueber der Stufe bis 15 m - dann gilt der Grundwert,
   nicht etwa die letzte Stufe. */
const drueber = wzpAuswerten(
  [{ name: "Fichte", anzahl: 10, hoehen: [20], durchmesser: [30] }],
  4, { Fichte: "0.5" }, 60, { Fichte: [{ bis: 15, wert: 0.55 }] },
);
pruefe("Mittelhöhe über der letzten Stufe", drueber.jeArt[0].formzahl, 0.5);

titel("SPEICHER – Höhenstufen überleben das Laden");
let roh = null;
globalThis.localStorage = { getItem: () => roh, setItem: () => {} };
const { laden } = await import("../src/baum/speicher.js");

roh = JSON.stringify({ version: 2, modus: "wzp", formzahlen: { Fichte: "0.5" } });
pruefe("alter Stand ohne Stufen", JSON.stringify(laden().formzahlStufen), "{}");

roh = JSON.stringify({ formzahlStufen: { Fichte: [{ bis: "15", wert: "0,55" }] } });
pruefe("eingetragene Stufen bleiben als Text",
  JSON.stringify(laden().formzahlStufen), '{"Fichte":[{"bis":"15","wert":"0,55"}]}');

roh = JSON.stringify({ formzahlStufen: { Fichte: [] } });
pruefe("leere Liste wird nicht behalten", JSON.stringify(laden().formzahlStufen), "{}");

roh = JSON.stringify({ formzahlStufen: 17 });
pruefe("Müll statt Stufen wirft nichts um", JSON.stringify(laden().formzahlStufen), "{}");

roh = JSON.stringify({ formzahlStufen: { Fichte: [null, 5, { bis: 15, wert: 0.55 }] } });
pruefe("kaputte Zeilen fallen heraus",
  JSON.stringify(laden().formzahlStufen), '{"Fichte":[{"bis":"15","wert":"0.55"}]}');

titel("STUPS");
/* Der Stups darf nie etwas abbrechen: Auf dem iPhone gibt es ihn nicht,
   und manche Browser werfen, wenn die Seite im Hintergrund liegt. */
/* navigator hat in Node wie im Browser nur einen Getter - schlichtes
   Zuweisen laeuft ins Leere bzw. wirft. Dieselbe Falle wie damals bei
   navigator.xr. */
const setzeNavigator = (wert) =>
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: wert });

setzeNavigator({});
pruefe("ohne vibrate() still und ohne Fehler", stups(FESTGEHALTEN), false);

const gerufen = [];
setzeNavigator({ vibrate: (m) => (gerufen.push(m), true) });
pruefe("mit vibrate() wird gestupst", stups(FESTGEHALTEN), true);
pruefe("und zwar genau einmal", gerufen.length, 1);
pruefe("kurz beim Festhalten", FESTGEHALTEN, 70);
pruefe("zweimal beim Fertigwerden", FERTIG.join(","), "70,110,70");
/* Aus dem Feldtest: "da ist kein Stups". Sehr kurze Impulse schluckt die
   Mechanik vieler Geraete - der Motor kommt gar nicht erst in Bewegung. */
pruefe("nichts unter 20 ms, das spuert man nicht",
  Math.min(GEZAEHLT, FESTGEHALTEN, ...FERTIG) >= 20, true);
pruefe("Zaehlen bleibt kuerzer als Messen", GEZAEHLT < FESTGEHALTEN, true);

pruefe("ohne Schnittstelle: nicht moeglich", (setzeNavigator({}), stupsMoeglich()), false);
pruefe("mit Schnittstelle: moeglich",
  (setzeNavigator({ vibrate: () => true }), stupsMoeglich()), true);

setzeNavigator({ vibrate: () => false });
pruefe("abgelehnter Stups meldet sich ehrlich", stups(FERTIG), false);

setzeNavigator({ vibrate: () => { throw new Error("Hintergrund"); } });
pruefe("ein werfender Browser bricht nichts ab", stups(FERTIG), false);

titel("EINSTELLUNGEN");
{
  let abgelegt = null;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => abgelegt,
      setItem: (_, w) => { abgelegt = w; },
    },
  });
  const { einstellungenLaden, setzeEinstellung, holeEinstellungen } =
    await import("../src/einstellungen.js");

  abgelegt = null;
  const start = einstellungenLaden();
  pruefe("ohne gemerkte Wahl: Bildschirm wachhalten an", start.wach, true);
  pruefe("und Stups an", start.stups, true);

  setzeEinstellung("stups", false);
  pruefe("abgeschaltet bleibt abgeschaltet", holeEinstellungen().stups, false);
  pruefe("das andere bleibt unberührt", holeEinstellungen().wach, true);
  pruefe("und es wird gemerkt", JSON.parse(abgelegt).stups, false);

  abgelegt = JSON.stringify({ wach: false, stups: true });
  pruefe("Gemerktes gewinnt beim Laden", einstellungenLaden().wach, false);

  abgelegt = "{kaputt";
  pruefe("kaputter Eintrag wirft nichts um", einstellungenLaden().wach, true);

  abgelegt = JSON.stringify({ wach: "ja" });
  pruefe("Unsinn statt Schalter: Standard", einstellungenLaden().wach, true);

  setzeEinstellung("unbekannt", true);
  pruefe("ein unbekannter Schalter wird nicht angelegt",
    "unbekannt" in holeEinstellungen(), false);
}

titel("CO₂ aus dem Vorrat – gegen Thünen Working Paper 239 (Abweichung höchstens 8 %)");
{
  // Verbleibender Bestand: Art, Alter/Ertragsklasse, Vorrat m³/ha, t CO₂/ha
  for (const [art, wo, fm, soll] of [
    ["Kiefer", "60 J. I", 330, 319], ["Kiefer", "100 J. I", 429, 427], ["Kiefer", "100 J. III", 282, 300],
    ["Fichte", "60 J. I", 529, 456], ["Fichte", "100 J. I", 754, 656],
    ["Buche", "80 J. III", 250, 365], ["Buche", "120 J. III", 403, 551],
    ["Eiche", "80 J. I", 303, 421], ["Eiche", "120 J. II", 331, 453],
    ["Douglasie", "80 J. I", 807, 763],
  ]) {
    const ist = kohlenstoff([{ art, fm }]).co2;
    pruefe(`${art} ${wo}: ${r(ist, 0)} statt ${soll} t`, Math.abs(ist / soll - 1) <= 0.08, true);
  }
  pruefe("eigene Art wird genannt, nicht geraten", JSON.stringify(kohlenstoff([{ art: "Robinie", fm: 50 }])),
    '{"co2":0,"biomasse":0,"ohneFaktor":["Robinie"]}');
}

titel("POSITION MITTELN (Monitoring)");
{
  const m = mittle([
    { breite: 52.0, laenge: 14.0, genauigkeit: 3 },
    { breite: 52.0001, laenge: 14.0001, genauigkeit: 6 },
  ]);
  // Gewichte 1/9 und 1/36 -> 4:1, also 1/5 des Abstands Richtung zweitem Fix
  pruefe("genauer Fix zählt 4× so viel (Breite)", r(m.breite, 6), 52.00002);
  pruefe("Genauigkeit = bester Einzelfix", m.genauigkeit, 3);
  pruefe("Anzahl", m.anzahl, 2);
  pruefe("ohne Fix: nichts", mittle([]), null);
  pruefe("kaputter Fix wird übergangen", mittle([{ breite: NaN, laenge: 1, genauigkeit: 2 }, { breite: 1, laenge: 2, genauigkeit: 0 }]), null);
}

titel("BLUETOOTH-GERÄTE lesen (Vertex, GNSS)");
{
  // Beispiel aus dem Haglöf-Handbuch (Vertex Laser Geo)
  const h = lesePhgf("$PHGF,HVV,10.2,M,2.3,D,38.4,D,10.4,M,21.6,M,*3F");
  pruefe("PHGF HVV: Horizontaldistanz", h.m, 10.2);
  pruefe("PHGF HVV: Azimut 2,3° in gon", r(h.gon, 3), 2.556);
  pruefe("PHGF in Fuß wird Meter", r(lesePhgf("$PHGF,HVV,10,F,,,,,,,,*00").m, 3), 3.048);
  pruefe("PHGF TREE ist keine Distanz", lesePhgf("$PHGF,TREE,M,1,270,200,,*4A"), null);
  const g = leseGga("$GPGGA,092750.000,5321.6802,N,00630.3372,W,4,8,1.03,61.7,M,55.2,M,,*76");
  pruefe("GGA Breite", r(g.breite, 5), 53.36134);
  pruefe("GGA Länge West negativ", r(g.laenge, 5), -6.50562);
  pruefe("GGA RTK fix → 3 cm", g.genauigkeit, 0.03);
  pruefe("GGA ohne Fix → nichts", leseGga("$GNGGA,092750,,,,,0,0,,,M,,M,,*00"), null);
  pruefe("Einzelzahl 12,4 m", leseEinzelzahl("12,4 m").m, 12.4);
  pruefe("ganze Zahl allein ist keine Distanz", leseEinzelzahl("0000"), null);
  const lies = neuerLeser();
  const erg = [...lies("0000\r\n0000\r\n00"), ...lies("00\r\n1234\r\n105\r\n")];
  pruefe("Fünf-Zeilen-Block (Geo2 BLE): 1234 cm", erg.length === 1 && erg[0].m, 12.34);
  const lies2 = neuerLeser();
  const zerteilt = [...lies2("$PHGF,HVV,7.5,M,"), ...lies2("90.0,D,1.0,D,7.5,M,1.2,M,*11\r\n")];
  pruefe("über zwei Pakete verteilt", zerteilt[0]?.m, 7.5);
  pruefe("Azimut 90° = 100 gon", zerteilt[0]?.gon, 100);
}

console.log(`\nERGEBNIS: ${ok} in Ordnung, ${schlecht} Fehler`);
process.exit(schlecht ? 1 : 0);
