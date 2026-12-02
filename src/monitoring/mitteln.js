/* Ist-Position mitteln: statt eines einzelnen Handy-Fixes werden bis zu
   MITTEL_ZEIT_MS lang alle Fixe gesammelt und gewichtet gemittelt.
   Unter Kronendach springt ein einzelner Fix oft um mehrere Meter, der
   Mittelwert liegt meist ruhiger.

   Gewicht = 1 / Genauigkeit^2: ein Fix mit ±3 m zaehlt viermal so viel wie
   einer mit ±6 m. Als Genauigkeit des Ergebnisses gilt bewusst die des
   besten Einzelfixes und nicht die (viel kleinere) Formel fuer unabhaengige
   Messungen: aufeinanderfolgende GPS-Fixe haben denselben Fehler (Kronendach,
   Mehrwege), die Formel wuerde eine Genauigkeit vortaeuschen, die es nicht gibt.

   Liefert ein externer Empfaenger die Position ueber Android ("Pseudo-
   standort"), laeuft das genauso - dann sind die Fixe einfach genauer. */

export const MITTEL_ZEIT_MS = 30000;
// Kommt so lange gar kein Fix, wird aufgegeben (wie werkzeuge/gps.js).
export const ERSTER_FIX_MS = 12000;

export function mittle(fixe) {
  const gut = fixe.filter(
    (f) => Number.isFinite(f.breite) && Number.isFinite(f.laenge) && f.genauigkeit > 0,
  );
  if (!gut.length) return null;
  let summe = 0, breite = 0, laenge = 0, beste = Infinity;
  for (const f of gut) {
    const w = 1 / (f.genauigkeit * f.genauigkeit);
    summe += w;
    breite += w * f.breite;
    laenge += w * f.laenge;
    beste = Math.min(beste, f.genauigkeit);
  }
  return { breite: breite / summe, laenge: laenge / summe, genauigkeit: beste, anzahl: gut.length };
}

/* Startet das Sammeln. beiFix(stand) kommt nach jedem Fix mit dem
   aktuellen Mittel und der verstrichenen Zeit, fertig(stand) einmal am Ende
   (Zeit um oder vorzeitig beendet), fehler(grund) wenn gar nichts kam.
   Rueckgabe: beenden() - uebernimmt das bisherige Mittel sofort. */
export function starteMittelung({ beiFix, fertig, fehler, zeit = MITTEL_ZEIT_MS }) {
  const geo = globalThis.navigator?.geolocation;
  if (!geo) {
    fehler("kein-gps");
    return () => {};
  }
  const fixe = [];
  const start = Date.now();
  let vorbei = false;
  let id = null;
  let uhr = null;
  let ersteFrist = null;

  const schluss = () => {
    if (vorbei) return;
    vorbei = true;
    if (id != null) geo.clearWatch(id);
    clearTimeout(uhr);
    clearTimeout(ersteFrist);
    const stand = mittle(fixe);
    stand ? fertig(stand) : fehler("nicht-verfuegbar");
  };

  id = geo.watchPosition(
    ({ coords }) => {
      if (vorbei) return;
      fixe.push({ breite: coords.latitude, laenge: coords.longitude, genauigkeit: coords.accuracy });
      beiFix({ ...mittle(fixe), sekunden: Math.round((Date.now() - start) / 1000) });
    },
    () => {
      // Einzelne Aussetzer sind normal; erst ohne jeden Fix aufgeben.
      if (!fixe.length) schluss();
    },
    { enableHighAccuracy: true, maximumAge: 0 },
  );
  uhr = setTimeout(schluss, zeit);
  ersteFrist = setTimeout(() => { if (!fixe.length) schluss(); }, ERSTER_FIX_MS);
  return schluss;
}
