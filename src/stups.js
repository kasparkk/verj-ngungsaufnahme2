/* Ein kurzer Stups, wenn ein Wert sitzt.

   Beim Peilen schaut man den Baum an, nicht den Bildschirm. Ein Haken,
   den man erst sieht, wenn man den Kopf senkt, kommt zu spaet - bis
   dahin hat man das Handy schon bewegt. Spueren kann man es, ohne
   wegzuschauen.

   Drei Muster, mehr nicht:
     GEZAEHLT      ein Ticken - die Pflanze ist drin
     FESTGEHALTEN  ein kurzer Stups - der Winkel ist drin
     FERTIG        zwei Stuepse - Hoehe steht, du kannst absetzen

   Es gibt das nicht ueberall: Auf dem iPhone kennt Safari vibrate()
   nicht, und auf Android unterdrueckt das System die Vibration, wenn
   "Vibration bei Beruehrung" aus ist oder der Energiesparmodus laeuft -
   der Browser nimmt den Auftrag dann an, zu spueren ist aber nichts.
   Deshalb ist der Stups nirgends die einzige Rueckmeldung, sondern
   kommt zu dem, was ohnehin auf dem Bildschirm steht. Faellt er weg,
   faellt nichts aus. */

/* Die Laengen sind nach dem ersten Feldtest hochgesetzt worden: "da ist
   kein Stups". Sehr kurze Impulse schluckt die Mechanik vieler Geraete
   einfach - der Motor kommt in 15 ms gar nicht erst in Bewegung. Unter
   etwa 20 ms ist deshalb nichts zu spueren, auch wenn der Browser den
   Auftrag brav annimmt. */
/* Zweite Runde (Dez. 2026): auf dem CMF Phone war auch mit 25/40 ms bei
   eingeschalteter Beruehrungs-Vibration nichts zu spueren. Guenstige
   Unwuchtmotoren brauchen 50-70 ms, bis sie ueberhaupt anlaufen. */
export const FESTGEHALTEN = 70;
export const FERTIG = [70, 110, 70];
/* Beim Zaehlen kuerzer als beim Messen: ein Ticken, kein Brummen. Bei
   siebzig Kiefern im Probekreis ist das der Unterschied zwischen
   Bestaetigung und Belaestigung. */
export const GEZAEHLT = 50;

/* Kennt das Geraet ueberhaupt eine Vibration?

   Wichtig fuer die Probe in den Einstellungen: Ein Stups, der nicht
   ankommt, hat zwei ganz verschiedene Ursachen - entweder gibt es die
   Schnittstelle nicht (iPhone), oder das System unterdrueckt sie
   (Vibration bei Beruehrung aus, Energiesparmodus). Das eine kann die
   App sagen, das andere nicht. */
export function stupsMoeglich() {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

export function stups(muster) {
  try {
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
    return navigator.vibrate(muster) !== false;
  } catch {
    /* Manche Browser werfen, wenn die Seite im Hintergrund liegt oder der
       Nutzer die Seite noch nie beruehrt hat. Ein nicht gespuerter Stups
       darf keine Messung abbrechen. */
    return false;
  }
}
