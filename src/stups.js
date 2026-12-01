import { holeEinstellungen } from "./einstellungen.js";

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

/* Klick statt Vibration. Manche Android-Handys geben die Vibration einer
   Webseite nicht weiter (Chrome nimmt sie an, der Motor bleibt still),
   obwohl das System-Feedback beim langen Druecken geht. Ein Ton kommt
   dagegen immer an. Je "an"-Abschnitt des Musters ein kurzer Klick. */
let audio = null;
function klick(muster) {
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    audio = audio || new AC();
    if (audio.state === "suspended") audio.resume();
    const teile = Array.isArray(muster) ? muster : [muster];
    let t = audio.currentTime;
    teile.forEach((ms, i) => {
      if (i % 2 === 0) {
        const dauer = Math.min(ms, 60) / 1000;
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.frequency.value = 1800;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.25, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + dauer + 0.01);
        t += dauer;
      } else t += ms / 1000;
    });
  } catch {
    /* kein Ton - kein Problem */
  }
}

/* iPhone (iOS 18+): Safari kennt vibrate() nicht, gibt aber beim Umlegen
   eines Schalters (<input type="checkbox" switch>) ein Haptik-Feedback.
   Ein unsichtbarer Schalter, den wir per Klick umlegen, loest es aus. */
let iosSchalter = null;
function iosHaptik() {
  try {
    if (typeof document === "undefined") return false;
    if (!iosSchalter) {
      const label = document.createElement("label");
      label.setAttribute("aria-hidden", "true");
      label.style.cssText = "position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.setAttribute("switch", "");
      label.appendChild(input);
      document.body.appendChild(label);
      iosSchalter = label;
    }
    iosSchalter.click();
    return true;
  } catch {
    return false;
  }
}

export function stups(muster) {
  try {
    if (holeEinstellungen().ton) klick(muster);
    if (typeof navigator === "undefined") return false;
    if (typeof navigator.vibrate !== "function") return iosHaptik() && false;
    return navigator.vibrate(muster) !== false;
  } catch {
    /* Manche Browser werfen, wenn die Seite im Hintergrund liegt oder der
       Nutzer die Seite noch nie beruehrt hat. Ein nicht gespuerter Stups
       darf keine Messung abbrechen. */
    return false;
  }
}
